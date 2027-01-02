import { describe, expect, it } from 'vitest';
import type { SetPerformance, WeightUnit } from './set-performance';
import {
	defaultProgressionPolicy,
	suggestTarget,
	workingSets,
	type AttemptedSession,
	type AttemptedSet,
	type SuggestionReason
} from './target-suggestion';

const PLANNED = '2026-07-15';

type Load = [reps: number, weight: number | null, unit?: WeightUnit];
const performance = ([reps, weight, weightUnit = 'kg']: Load): SetPerformance => ({
	reps,
	weight,
	weightUnit
});
/** One set: its target, then its result. The result is the target itself when left out. */
const set = (target: Load, result: Load | null = target): AttemptedSet => ({
	target: performance(target),
	result: result && performance(result)
});
/** Latest first, two days apart. */
const history = (...sessions: AttemptedSet[][]): AttemptedSession[] =>
	sessions.map((sets, index) => ({
		date: `2026-07-${String(13 - index * 2).padStart(2, '0')}`,
		sets
	}));

const hit = [set([8, 100]), set([8, 100])];
const missed = [set([8, 100]), set([8, 100], [6, 100])];

describe('progression', () => {
	it.each<[string, AttemptedSession[], Load, Partial<SuggestionReason>]>([
		[
			'adds one step of kg',
			history(hit, hit),
			[8, 102.5],
			{ code: 'reached_load', sessions: 2, weight: 100, weightUnit: 'kg' }
		],
		[
			'adds one step of lb',
			history([set([5, 225, 'lb'])], [set([5, 225, 'lb'])]),
			[5, 230, 'lb'],
			{ code: 'reached_load', weight: 225, weightUnit: 'lb' }
		],
		[
			'adds a step at exactly the bound',
			history([set([8, 50])], [set([8, 50])]),
			[8, 52.5],
			{ code: 'reached_load', sessions: 2 }
		],
		[
			'adds a rep when a step would cross the bound',
			history([set([8, 47.5])], [set([8, 47.5])]),
			[9, 47.5],
			{
				code: 'reached_step_too_large',
				sessions: 2,
				weight: 47.5,
				weightUnit: 'kg',
				step: 2.5,
				maxLoadIncrease: 0.05
			}
		],
		[
			'adds a rep to bodyweight sets',
			history([set([8, null])], [set([8, null])]),
			[9, null],
			{ code: 'reached_bodyweight', sessions: 2 }
		],
		[
			'continues from the load that was lifted, not the one that was planned',
			history([set([8, 100], [8, 110])], [set([8, 100], [9, 110])]),
			[8, 112.5],
			{ code: 'reached_load', weight: 110 }
		],
		[
			'continues from the lightest of the heavier sets',
			history(
				[set([8, 100], [8, 105]), set([8, 100], [8, 102.5])],
				[set([8, 100], [8, 105]), set([8, 100], [8, 102.5])]
			),
			[8, 105],
			{ code: 'reached_load', weight: 102.5 }
		],
		[
			'counts an earlier, heavier success',
			history(hit, [set([8, 105])]),
			[8, 102.5],
			{ code: 'reached_load', sessions: 2 }
		],
		[
			'compares sessions recorded in different units',
			history([set([8, 220, 'lb'])], [set([8, 100])]),
			[8, 225, 'lb'],
			{ code: 'reached_load', weight: 220, weightUnit: 'lb' }
		],
		[
			'keeps loads to two decimals',
			history([set([8, 61.51])], [set([8, 61.51])]),
			[8, 64.01],
			{ code: 'reached_load', weight: 61.51 }
		],
		[
			'passes over a session without any result',
			history([set([8, 100], null), set([8, 100], null)], hit, hit),
			[8, 102.5],
			{ code: 'reached_load', sessions: 2 }
		],
		[
			'passes over a session in which only the warm-up was done',
			history([set([5, 60]), set([8, 100], null), set([8, 100], null)], hit, hit),
			[8, 102.5],
			{ code: 'reached_load', sessions: 2 }
		],
		[
			'ignores warm-ups, even missed ones',
			history([set([5, 60], null), ...hit], [set([8, 60]), ...hit]),
			[8, 102.5],
			{ code: 'reached_load', sessions: 2 }
		]
	])('%s', (_, sessions, target, reason) => {
		expect(suggestTarget(sessions, PLANNED)).toEqual({
			kind: 'increase',
			target: performance(target),
			setCount: workingSets(sessions[0].sets, (entry) => entry.target).length,
			reason: expect.objectContaining(reason)
		});
	});
});

describe('plateau', () => {
	it.each<[string, AttemptedSession[], Load, Partial<SuggestionReason>]>([
		[
			'after one success at a new load',
			history([set([8, 102.5])], hit),
			[8, 102.5],
			{ code: 'reached_too_few_times', sessions: 1 }
		],
		[
			'after one success at more reps',
			history([set([9, 40])], [set([8, 40])]),
			[9, 40],
			{ code: 'reached_too_few_times', sessions: 1 }
		],
		[
			'after a success that follows a miss',
			history(hit, missed, hit),
			[8, 100],
			{ code: 'reached_too_few_times', sessions: 1 }
		],
		['after one session that fell short', history(missed, hit), [8, 100], { code: 'missed_once' }],
		[
			'after a skipped set',
			history([set([8, 100]), set([8, 100], null)], hit),
			[8, 100],
			{ code: 'missed_once' }
		],
		[
			'at the planned load when what was lifted is no heavier than the warm-up',
			history([set([5, 90]), set([8, 100], [8, 90])], hit),
			[8, 100],
			{ code: 'missed_once' }
		],
		[
			'at the load that was really lifted when it was lighter',
			history([set([8, 100], [8, 90])], hit),
			[8, 90],
			{ code: 'missed_once' }
		],
		[
			'when bodyweight reps reach the ceiling',
			history([set([15, null])], [set([15, null])]),
			[15, null],
			{ code: 'reached_max_reps', maxReps: 15 }
		]
	])('holds %s', (_, sessions, target, reason) => {
		expect(suggestTarget(sessions, PLANNED)).toMatchObject({
			kind: 'hold',
			target: performance(target),
			reason: expect.objectContaining(reason)
		});
	});
});

describe('regression', () => {
	it.each<[string, AttemptedSession[], Load, Partial<SuggestionReason>]>([
		[
			'takes 10% off',
			history(missed, missed),
			[8, 90],
			{ code: 'missed_less_load', sessions: 2, backOff: 0.1 }
		],
		[
			'rounds down to a step',
			history([set([5, 225, 'lb'], [3, 225, 'lb'])], [set([5, 225, 'lb'], [4, 225, 'lb'])]),
			[5, 200, 'lb'],
			{ code: 'missed_less_load' }
		],
		[
			'keeps backing off while sets fall short',
			history([set([8, 90], [5, 90])], missed, missed),
			[8, 80],
			{ code: 'missed_less_load' }
		],
		[
			'counts misses on both sides of a session without any result',
			history(missed, [set([8, 100], null)], missed),
			[8, 90],
			{ code: 'missed_less_load', sessions: 2 }
		],
		[
			'takes reps off when less load would be no more than the warm-up',
			history([set([3, 95]), ...missed], [set([3, 95]), ...missed]),
			[6, 100],
			{ code: 'missed_fewer_reps', sessions: 2 }
		],
		[
			'takes load off down to just above the warm-up',
			history([set([3, 87.5]), ...missed], [set([3, 87.5]), ...missed]),
			[8, 90],
			{ code: 'missed_less_load' }
		],
		[
			'takes reps off when the load is too small to cut by a step',
			history([set([8, 5], [6, 5])], [set([8, 5], [6, 5])]),
			[6, 5],
			{ code: 'missed_fewer_reps', sessions: 2 }
		],
		[
			'takes reps off bodyweight sets',
			history([set([8, null], [5, null])], [set([8, null], [6, null])]),
			[6, null],
			{ code: 'missed_fewer_reps', sessions: 2 }
		]
	])('%s', (_, sessions, target, reason) => {
		expect(suggestTarget(sessions, PLANNED)).toMatchObject({
			kind: 'back_off',
			target: performance(target),
			reason: expect.objectContaining(reason)
		});
	});

	it('has nothing left to take off a single bodyweight rep', () => {
		const failed = [set([1, null], [0, null])];
		expect(suggestTarget(history(failed, failed), PLANNED)).toMatchObject({
			kind: 'hold',
			target: { reps: 1 },
			reason: { code: 'missed_at_minimum' }
		});
	});
});

describe('no suggestion', () => {
	it.each<[string, AttemptedSession[], Partial<SuggestionReason>]>([
		['without history', [], { code: 'too_few_sessions', needed: 2, recentDays: 42, sessions: 0 }],
		['after one session', history(hit), { code: 'too_few_sessions', sessions: 1 }],
		[
			'from two sessions without any result',
			history([set([8, 100], null)], [set([8, 100], null)]),
			{ code: 'too_few_sessions', sessions: 0 }
		],
		[
			'from one of two sessions',
			history([set([8, 100], null)], missed),
			{ code: 'too_few_sessions', sessions: 1 }
		],
		[
			'when the sessions are too old',
			[
				{ date: '2026-06-03', sets: hit },
				{ date: '2026-06-02', sets: hit }
			],
			{ code: 'too_few_sessions', sessions: 1 }
		],
		[
			'from sessions dated after the one being planned',
			[
				{ date: '2026-07-16', sets: hit },
				{ date: '2026-07-15', sets: hit }
			],
			{ code: 'too_few_sessions', sessions: 1 }
		],
		[
			'when the heaviest sets differ in reps',
			history([set([8, 100]), set([6, 100])], hit),
			{ code: 'mixed_rep_targets' }
		],
		['when the target has no reps', history([set([0, 100])], hit), { code: 'mixed_rep_targets' }],
		[
			'when bodyweight and load are mixed',
			history([set([8, null])], [set([8, 20])]),
			{ code: 'mixed_loads' }
		]
	])('%s', (_, sessions, reason) => {
		expect(suggestTarget(sessions, PLANNED)).toEqual({
			kind: 'none',
			reason: expect.objectContaining(reason)
		});
	});
});

describe('the bound', () => {
	it('is never crossed, whatever the load', () => {
		for (const unit of ['kg', 'lb'] as const) {
			for (let weight = 1; weight <= 400; weight += 0.25) {
				const session = [set([8, weight, unit])];
				const suggestion = suggestTarget(history(session, session), PLANNED);
				if (suggestion.kind === 'none') throw new Error(suggestion.reason.code);
				const { target } = suggestion;
				expect(target.weight! - weight).toBeLessThanOrEqual(weight * 0.05);
				expect(target.reps - 8 + (target.weight! > weight ? 1 : 0)).toBe(1);
			}
		}
	});

	it('follows the policy it is given', () => {
		const policy = {
			...defaultProgressionPolicy,
			successesBeforeIncrease: 3,
			loadStep: { kg: 1, lb: 2 }
		};
		expect(suggestTarget(history(hit, hit), PLANNED, policy).kind).toBe('none');
		expect(suggestTarget(history(hit, hit, hit), PLANNED, policy)).toMatchObject({
			target: { weight: 101 },
			reason: { code: 'reached_load', sessions: 3, weight: 100 }
		});
	});
});
