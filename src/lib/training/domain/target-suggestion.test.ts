import { describe, expect, it } from 'vitest';
import type { SetPerformance, WeightUnit } from './set-performance';
import {
	defaultProgressionPolicy,
	suggestTarget,
	workingSets,
	type AttemptedSession,
	type AttemptedSet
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
	it.each<[string, AttemptedSession[], Load, RegExp]>([
		['adds one step of kg', history(hit, hit), [8, 102.5], /completed twice at 100 kg/],
		[
			'adds one step of lb',
			history([set([5, 225, 'lb'])], [set([5, 225, 'lb'])]),
			[5, 230, 'lb'],
			/225 lb/
		],
		[
			'adds a step at exactly the bound',
			history([set([8, 50])], [set([8, 50])]),
			[8, 52.5],
			/twice/
		],
		[
			'adds a rep when a step would cross the bound',
			history([set([8, 47.5])], [set([8, 47.5])]),
			[9, 47.5],
			/Add a rep first: 2.5 kg more would be over 5%/
		],
		[
			'adds a rep to bodyweight sets',
			history([set([8, null])], [set([8, null])]),
			[9, null],
			/twice\.$/
		],
		[
			'continues from the load that was lifted, not the one that was planned',
			history([set([8, 100], [8, 110])], [set([8, 100], [9, 110])]),
			[8, 112.5],
			/110 kg/
		],
		[
			'continues from the lightest of the heavier sets',
			history(
				[set([8, 100], [8, 105]), set([8, 100], [8, 102.5])],
				[set([8, 100], [8, 105]), set([8, 100], [8, 102.5])]
			),
			[8, 105],
			/102.5 kg/
		],
		[
			'counts an earlier, heavier success',
			history(hit, [set([8, 105])]),
			[8, 102.5],
			/completed twice/
		],
		[
			'compares sessions recorded in different units',
			history([set([8, 220, 'lb'])], [set([8, 100])]),
			[8, 225, 'lb'],
			/220 lb/
		],
		[
			'keeps loads to two decimals',
			history([set([8, 61.51])], [set([8, 61.51])]),
			[8, 64.01],
			/61.51 kg/
		],
		[
			'passes over a session without any result',
			history([set([8, 100], null), set([8, 100], null)], hit, hit),
			[8, 102.5],
			/twice/
		],
		[
			'passes over a session in which only the warm-up was done',
			history([set([5, 60]), set([8, 100], null), set([8, 100], null)], hit, hit),
			[8, 102.5],
			/twice/
		],
		[
			'ignores warm-ups, even missed ones',
			history([set([5, 60], null), ...hit], [set([8, 60]), ...hit]),
			[8, 102.5],
			/twice/
		]
	])('%s', (_, sessions, target, reason) => {
		expect(suggestTarget(sessions, PLANNED)).toEqual({
			kind: 'increase',
			target: performance(target),
			setCount: workingSets(sessions[0].sets, (entry) => entry.target).length,
			reason: expect.stringMatching(reason)
		});
	});
});

describe('plateau', () => {
	it.each<[string, AttemptedSession[], Load, RegExp]>([
		['after one success at a new load', history([set([8, 102.5])], hit), [8, 102.5], /once/],
		[
			'after one success at more reps',
			history([set([9, 40])], [set([8, 40])]),
			[9, 40],
			/completed once/
		],
		['after a success that follows a miss', history(hit, missed, hit), [8, 100], /once/],
		['after one session that fell short', history(missed, hit), [8, 100], /fell short/],
		['after a skipped set', history([set([8, 100]), set([8, 100], null)], hit), [8, 100], /short/],
		[
			'at the planned load when what was lifted is no heavier than the warm-up',
			history([set([5, 90]), set([8, 100], [8, 90])], hit),
			[8, 100],
			/fell short/
		],
		[
			'at the load that was really lifted when it was lighter',
			history([set([8, 100], [8, 90])], hit),
			[8, 90],
			/fell short/
		],
		[
			'when bodyweight reps reach the ceiling',
			history([set([15, null])], [set([15, null])]),
			[15, null],
			/no reps beyond 15/
		]
	])('holds %s', (_, sessions, target, reason) => {
		expect(suggestTarget(sessions, PLANNED)).toMatchObject({
			kind: 'hold',
			target: performance(target),
			reason: expect.stringMatching(reason)
		});
	});
});

describe('regression', () => {
	it.each<[string, AttemptedSession[], Load, RegExp]>([
		['takes 10% off', history(missed, missed), [8, 90], /twice in a row, so take about 10% off/],
		[
			'rounds down to a step',
			history([set([5, 225, 'lb'], [3, 225, 'lb'])], [set([5, 225, 'lb'], [4, 225, 'lb'])]),
			[5, 200, 'lb'],
			/10%/
		],
		[
			'keeps backing off while sets fall short',
			history([set([8, 90], [5, 90])], missed, missed),
			[8, 80],
			/10%/
		],
		[
			'counts misses on both sides of a session without any result',
			history(missed, [set([8, 100], null)], missed),
			[8, 90],
			/twice in a row/
		],
		[
			'takes reps off when less load would be no more than the warm-up',
			history([set([3, 95]), ...missed], [set([3, 95]), ...missed]),
			[6, 100],
			/fewer reps/
		],
		[
			'takes load off down to just above the warm-up',
			history([set([3, 87.5]), ...missed], [set([3, 87.5]), ...missed]),
			[8, 90],
			/10%/
		],
		[
			'takes reps off when the load is too small to cut by a step',
			history([set([8, 5], [6, 5])], [set([8, 5], [6, 5])]),
			[6, 5],
			/fewer reps/
		],
		[
			'takes reps off bodyweight sets',
			history([set([8, null], [5, null])], [set([8, null], [6, null])]),
			[6, null],
			/fewer reps/
		]
	])('%s', (_, sessions, target, reason) => {
		expect(suggestTarget(sessions, PLANNED)).toMatchObject({
			kind: 'back_off',
			target: performance(target),
			reason: expect.stringMatching(reason)
		});
	});

	it('has nothing left to take off a single bodyweight rep', () => {
		const failed = [set([1, null], [0, null])];
		expect(suggestTarget(history(failed, failed), PLANNED)).toMatchObject({
			kind: 'hold',
			target: { reps: 1 }
		});
	});
});

describe('no suggestion', () => {
	it.each<[string, AttemptedSession[], RegExp]>([
		['without history', [], /Needs 2 finished sessions .* within 6 weeks\. So far: 0\./],
		['after one session', history(hit), /So far: 1\./],
		[
			'from two sessions without any result',
			history([set([8, 100], null)], [set([8, 100], null)]),
			/with results .* So far: 0\./
		],
		['from one of two sessions', history([set([8, 100], null)], missed), /So far: 1\./],
		[
			'when the sessions are too old',
			[
				{ date: '2026-06-03', sets: hit },
				{ date: '2026-06-02', sets: hit }
			],
			/So far: 1\./
		],
		[
			'from sessions dated after the one being planned',
			[
				{ date: '2026-07-16', sets: hit },
				{ date: '2026-07-15', sets: hit }
			],
			/So far: 1\./
		],
		[
			'when the heaviest sets differ in reps',
			history([set([8, 100]), set([6, 100])], hit),
			/different rep targets/
		],
		['when the target has no reps', history([set([0, 100])], hit), /rep targets/],
		[
			'when bodyweight and load are mixed',
			history([set([8, null])], [set([8, 20])]),
			/mix bodyweight and added load/
		]
	])('%s', (_, sessions, reason) => {
		expect(suggestTarget(sessions, PLANNED)).toEqual({
			kind: 'none',
			reason: expect.stringMatching(reason)
		});
	});
});

describe('the bound', () => {
	it('is never crossed, whatever the load', () => {
		for (const unit of ['kg', 'lb'] as const) {
			for (let weight = 1; weight <= 400; weight += 0.25) {
				const session = [set([8, weight, unit])];
				const suggestion = suggestTarget(history(session, session), PLANNED);
				if (suggestion.kind === 'none') throw new Error(suggestion.reason);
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
			reason: 'All target reps completed 3 times at 100 kg.'
		});
	});
});
