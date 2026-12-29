import { describe, expect, it } from 'vitest';
import { addDays, startOfWeek } from './calendar';
import { KG_PER_LB } from './set-performance';
import {
	exerciseProgress,
	personalBests,
	preferredUnit,
	progressPeriod,
	strengthTrend,
	trainingProgress,
	type PerformedSet,
	type SessionPerformance
} from './training-progress';

// A Wednesday: its week runs from Monday 2026-07-13 to Sunday 2026-07-19.
const TODAY = '2026-07-15';

function performed(change: Partial<PerformedSet> = {}): PerformedSet {
	return {
		exerciseId: 1,
		sessionId: 1,
		sessionFinished: true,
		date: TODAY,
		reps: 10,
		weight: 100,
		weightUnit: 'kg',
		...change
	};
}

describe('weeks', () => {
	it.each([
		['2026-07-13', '2026-07-13'],
		['2026-07-19', '2026-07-13'],
		['2026-07-20', '2026-07-20'],
		['2027-01-01', '2026-12-28']
	])('puts %s in the week of %s', (date, monday) => {
		expect(startOfWeek(date)).toBe(monday);
	});
});

describe('period', () => {
	it.each([
		['4-weeks', '2026-06-22'],
		['12-weeks', '2026-04-27']
	] as const)('counts the current week in %s', (range, from) => {
		expect(progressPeriod(range, TODAY, [])).toEqual({ from, to: '2026-07-19' });
	});

	it('includes the first and last day and nothing beyond them', () => {
		const dates = ['2026-06-21', '2026-06-22', '2026-07-19', '2026-07-20'];
		const history = dates.map((date, sessionId) => performed({ date, sessionId, reps: 1 }));
		const progress = trainingProgress(history, '4-weeks', TODAY);
		expect(progress.completedWorkouts).toBe(2);
		expect(progress.volumeKg).toBe(200);
		expect(progress.bars.map(({ kgPerWeek }) => kgPerWeek)).toEqual([100, 0, 0, 100]);
	});

	it('stretches all time over every Workout Date, even one after today', () => {
		const history = [performed({ date: '2026-01-07' }), performed({ date: '2026-08-01' })];
		expect(progressPeriod('all-time', TODAY, history)).toEqual({
			from: '2026-01-05',
			to: '2026-08-02'
		});
		expect(trainingProgress(history, 'all-time', TODAY).volumeKg).toBe(2000);
	});
});

describe('summary', () => {
	it('is all zeroes without history', () => {
		expect(trainingProgress([], 'all-time', TODAY)).toMatchObject({
			completedWorkouts: 0,
			workoutsPerWeek: 0,
			volumeKg: 0,
			personalBests: 0,
			bars: [{ kgPerWeek: 0, inProgress: true }]
		});
	});

	it('counts results of an unfinished session, but not the session', () => {
		const progress = trainingProgress([performed({ sessionFinished: false })], '4-weeks', TODAY);
		expect(progress).toMatchObject({ completedWorkouts: 0, volumeKg: 1000 });
	});

	it('adds loads of both units and reports sets it cannot count', () => {
		const progress = trainingProgress(
			[performed(), performed({ weightUnit: 'lb' }), performed({ weight: null })],
			'4-weeks',
			TODAY
		);
		expect(progress.volumeKg).toBeCloseTo(1000 + 1000 * KG_PER_LB);
		expect(progress.setsWithoutLoad).toBe(1);
	});

	it('averages over the weeks since training began, not the empty weeks before', () => {
		const lastWeek = addDays(TODAY, -7);
		const newcomer = [
			performed({ date: lastWeek, sessionId: 1 }),
			performed({ date: lastWeek, sessionId: 2 }),
			performed({ sessionId: 3 })
		];
		expect(trainingProgress(newcomer, '12-weeks', TODAY).workoutsPerWeek).toBe(1.5);

		const returning = [performed({ date: '2025-01-01', sessionId: 9 }), ...newcomer];
		expect(trainingProgress(returning, '12-weeks', TODAY).workoutsPerWeek).toBe(3 / 12);
	});
});

describe('volume bars', () => {
	const weeksAgo = (weeks: number) => performed({ date: addDays(TODAY, -7 * weeks) });

	it.each([
		[51, 1, 52],
		[52, 4, 14],
		[207, 4, 52],
		[208, 13, 17],
		[2600, 52, 51],
		[2704, 104, 27],
		[93_600, 1820, 52]
	])('covers history from %i weeks ago with %i weeks per bar', (weeks, weeksPerBar, count) => {
		const progress = trainingProgress([weeksAgo(weeks)], 'all-time', TODAY);
		expect(progress.weeksPerBar).toBe(weeksPerBar);
		expect(progress.bars).toHaveLength(count);
		expect(progress.bars[0].from).toBe(progress.period.from);
		expect(progress.bars.at(-1)).toMatchObject({ to: progress.period.to, inProgress: true });
	});

	it('averages each bar over the weeks it really covers', () => {
		// 53 weeks: thirteen full bars and a first bar of a single week.
		const { bars } = trainingProgress([weeksAgo(52), weeksAgo(1)], 'all-time', TODAY);
		expect(bars[0].kgPerWeek).toBe(1000);
		expect(bars.at(-1)?.kgPerWeek).toBe(250);
	});
});

describe('Personal Bests', () => {
	const session = (sessionId: number, reps: number, weight: number | null, exerciseId = 1) =>
		performed({ sessionId, reps, weight, exerciseId });

	it('takes the first session as the baseline', () => {
		expect(personalBests([session(1, 5, 100), session(1, 5, 110)])).toEqual([]);
	});

	it('counts each improvement once, within a session too', () => {
		const history = [
			session(1, 5, 100),
			session(2, 5, 105),
			session(2, 5, 105),
			session(2, 6, 105),
			session(3, 5, 100),
			session(3, 5, 200, 2)
		];
		expect(personalBests(history)).toEqual([history[1], history[3]]);
	});

	it('ignores a baseline without reps', () => {
		expect(personalBests([session(1, 0, 100), session(2, 5, 60)])).toEqual([]);
	});

	it('compares with history from before the selected period', () => {
		const before = performed({ date: '2026-01-05', sessionId: 1, weight: 150 });
		const now = performed({ sessionId: 2, weight: 120 });
		expect(trainingProgress([before, now], '4-weeks', TODAY).personalBests).toBe(0);
	});
});

describe('one exercise', () => {
	it('finds its bests across units', () => {
		const heavy = performed({ reps: 1, weight: 230, weightUnit: 'lb' });
		const strong = performed({ sessionId: 2, reps: 10, weight: 100 });
		const progress = exerciseProgress([heavy, strong]);
		expect(progress.bestLoad).toBe(heavy);
		expect(progress.bestEstimatedMax?.set).toBe(strong);
		expect(progress.bestEstimatedMax?.kg).toBeCloseTo(133.33);
		expect(progress.sessions.map(({ topSet }) => topSet)).toEqual([heavy, strong]);
	});

	it('falls back to reps when no set has a load', () => {
		const sets = [8, 12, 10].map((reps) => performed({ reps, weight: null }));
		expect(exerciseProgress(sets)).toMatchObject({
			bestLoad: null,
			bestEstimatedMax: null,
			mostReps: sets[1],
			sessions: [{ setCount: 3, volumeKg: 0, topSet: sets[1], estimatedMaxKg: 0 }]
		});
	});

	it('claims no best for a set without reps', () => {
		expect(exerciseProgress([performed({ reps: 0 })])).toMatchObject({
			bestLoad: null,
			bestEstimatedMax: null,
			mostReps: null,
			sessions: [{ setCount: 1 }]
		});
	});
});

it.each([
	[['kg', 'lb', 'lb'], 'lb'],
	[['kg', 'lb'], 'kg'],
	[[], 'kg']
] as const)('prefers the most used unit of %j', (units, expected) => {
	expect(preferredUnit(units.map((weightUnit) => performed({ weightUnit })))).toBe(expected);
});

describe('strength trend', () => {
	const session = (sessionId: number, date: string, kg: number): SessionPerformance => ({
		sessionId,
		date,
		setCount: 1,
		volumeKg: kg,
		topSet: { reps: 1, weight: kg, weightUnit: 'kg' },
		estimatedMaxKg: kg
	});

	it('orders by Workout Date and leaves out sessions without a load', () => {
		const trend = strengthTrend([
			session(1, '2026-07-08', 100),
			session(2, '2026-07-06', 90),
			session(3, '2026-07-07', 0)
		]);
		expect(trend.weeksPerPoint).toBeNull();
		expect(trend.points.map(({ sessionId }) => sessionId)).toEqual([2, 1]);
	});

	it('keeps the best session of each stretch of a long history', () => {
		// Every other day for about eight years, a little stronger every time.
		const long = Array.from({ length: 1500 }, (_, index) =>
			session(index, addDays('2018-10-01', index * 2), 100 + index / 100)
		);
		const trend = strengthTrend(long);
		expect(trend.weeksPerPoint).toBe(13);
		expect(trend.points.length).toBeLessThanOrEqual(60);
		expect(trend.points.at(-1)).toBe(long.at(-1));
	});
});
