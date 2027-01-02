import type { AthleteId } from '$lib/training/domain/athlete-id';
import { db } from '$lib/server/db';
import { databaseTest } from '../../../../tests/harness/integration';
import { loadTraining as load, train, type Result } from '../../../../tests/harness/training';
import { describe, expect, vi } from 'vitest';
import { previousPerformance, trainingSessions } from '.';

/** The comparison for every set of the session, in order. */
async function compare(athleteId: AthleteId, workoutId: number) {
	const session = await load(athleteId, workoutId);
	const performance = await previousPerformance.forSession(athleteId, session);
	return {
		lastPerformed: performance.lastPerformed,
		sets: session.exercises.flatMap((entry) =>
			entry.sets.map((target) => performance.sets[target.id])
		)
	};
}

describe('Previous Performance', () => {
	databaseTest('has nothing to compare for a first-time exercise', async ({ harness }) => {
		const athlete = await harness.athlete();
		const squat = await harness.catalogExercise();
		const today = await train(athlete.id, '2026-07-13', [
			{ exerciseId: squat.id, results: [[8, 100], undefined] }
		]);

		expect(await compare(athlete.id, today)).toEqual({
			lastPerformed: {},
			sets: [
				{ previous: null, comparison: null, personalBest: null },
				{ previous: null, comparison: null, personalBest: null }
			]
		});
	});

	databaseTest('matches sets with the most recent session, set by set', async ({ harness }) => {
		const athlete = await harness.athlete();
		const squat = await harness.catalogExercise();
		await train(athlete.id, '2026-07-01', [{ exerciseId: squat.id, results: [[8, 90]] }]);
		await train(athlete.id, '2026-07-06', [
			{ exerciseId: squat.id, results: [[8, 100], null, [7, 100]] }
		]);
		// The exercise is planned but never performed here, so this session is not a comparison.
		await train(athlete.id, '2026-07-08', [{ exerciseId: squat.id, results: [undefined] }]);
		const today = await train(athlete.id, '2026-07-13', [
			{ exerciseId: squat.id, results: [[8, 102.5], [8, 102.5], undefined, undefined] }
		]);

		const { lastPerformed, sets } = await compare(athlete.id, today);

		expect(lastPerformed).toEqual({ [squat.id]: '2026-07-06' });
		expect(sets).toEqual([
			{
				previous: { reps: 8, weight: 100, weightUnit: 'kg' },
				comparison: { direction: 'up', change: 'load', amount: 2.5, weightUnit: 'kg' },
				personalBest: 'load'
			},
			// Skipped last time, and only repeats the best already set today.
			{ previous: null, comparison: null, personalBest: null },
			{
				previous: { reps: 7, weight: 100, weightUnit: 'kg' },
				comparison: null,
				personalBest: null
			},
			{ previous: null, comparison: null, personalBest: null }
		]);
	});

	databaseTest('judges a Personal Best against all history', async ({ harness }) => {
		const athlete = await harness.athlete();
		const squat = await harness.catalogExercise();
		await train(athlete.id, '2026-07-01', [{ exerciseId: squat.id, results: [[8, 120]] }]);
		await train(athlete.id, '2026-07-06', [
			{
				exerciseId: squat.id,
				results: [
					[8, 100],
					[8, 100]
				]
			}
		]);
		const today = await train(athlete.id, '2026-07-13', [
			{
				exerciseId: squat.id,
				results: [
					[8, 105],
					[9, 120]
				]
			}
		]);

		expect((await compare(athlete.id, today)).sets).toMatchObject([
			{ comparison: { change: 'load', amount: 5, weightUnit: 'kg' }, personalBest: null },
			{ comparison: { change: 'load', amount: 20, weightUnit: 'kg' }, personalBest: 'reps' }
		]);
	});

	databaseTest('reports a tie and normalizes mixed units', async ({ harness }) => {
		const athlete = await harness.athlete();
		const bench = await harness.catalogExercise();
		await train(athlete.id, '2026-07-06', [
			{
				exerciseId: bench.id,
				results: [
					[8, 185, 'lb'],
					[8, 185, 'lb']
				]
			}
		]);
		const today = await train(athlete.id, '2026-07-13', [
			{
				exerciseId: bench.id,
				results: [
					[8, 83.9],
					[8, 85]
				]
			}
		]);

		expect((await compare(athlete.id, today)).sets).toEqual([
			{
				previous: { reps: 8, weight: 185, weightUnit: 'lb' },
				comparison: { direction: 'same', change: 'none' },
				personalBest: null
			},
			{
				previous: { reps: 8, weight: 185, weightUnit: 'lb' },
				comparison: { direction: 'up', change: 'load', amount: 1.1, weightUnit: 'kg' },
				personalBest: 'load'
			}
		]);
	});

	databaseTest('never uses another Athlete’s history', async ({ harness }) => {
		const athlete = await harness.athlete();
		const other = await harness.athlete();
		const squat = await harness.catalogExercise();
		await train(other.id, '2026-07-06', [{ exerciseId: squat.id, results: [[8, 60]] }]);
		const today = await train(athlete.id, '2026-07-13', [
			{ exerciseId: squat.id, results: [[8, 100]] }
		]);

		expect(await compare(athlete.id, today)).toEqual({
			lastPerformed: {},
			sets: [{ previous: null, comparison: null, personalBest: null }]
		});
	});

	databaseTest('ignores sessions started after a reopened one', async ({ harness }) => {
		const athlete = await harness.athlete();
		const squat = await harness.catalogExercise();
		await train(athlete.id, '2026-07-01', [{ exerciseId: squat.id, results: [[8, 90]] }]);
		const reopened = await train(athlete.id, '2026-07-06', [
			{ exerciseId: squat.id, results: [[8, 95]] }
		]);
		await trainingSessions.finish(athlete.id, reopened);
		await train(athlete.id, '2026-07-13', [{ exerciseId: squat.id, results: [[8, 110]] }]);
		await trainingSessions.reopen(athlete.id, reopened);

		expect(await compare(athlete.id, reopened)).toMatchObject({
			lastPerformed: { [squat.id]: '2026-07-01' },
			sets: [{ comparison: { change: 'load', amount: 5, weightUnit: 'kg' }, personalBest: 'load' }]
		});
	});

	databaseTest('matches repeated appearances of an exercise in order', async ({ harness }) => {
		const athlete = await harness.athlete();
		const squat = await harness.catalogExercise();
		await train(athlete.id, '2026-07-06', [
			{ exerciseId: squat.id, results: [[3, 120]] },
			{ exerciseId: squat.id, results: [[10, 80]] }
		]);
		const today = await train(athlete.id, '2026-07-13', [
			{ exerciseId: squat.id, results: [undefined] },
			{ exerciseId: squat.id, results: [undefined] }
		]);

		expect((await compare(athlete.id, today)).sets.map(({ previous }) => previous)).toEqual([
			{ reps: 3, weight: 120, weightUnit: 'kg' },
			{ reps: 10, weight: 80, weightUnit: 'kg' }
		]);
	});

	databaseTest(
		'runs the same number of queries for any number of exercises',
		async ({ harness }) => {
			const athlete = await harness.athlete();
			const exercises = [];
			for (let index = 0; index < 5; index++) exercises.push(await harness.catalogExercise());
			const results: Result[] = [[8, 100]];
			await train(
				athlete.id,
				'2026-07-06',
				exercises.map(({ id }) => ({ exerciseId: id, results }))
			);
			const session = await load(
				athlete.id,
				await train(
					athlete.id,
					'2026-07-13',
					exercises.map(({ id }) => ({ exerciseId: id, results }))
				)
			);
			// Counts statements reaching the driver, however they are built.
			const execute = vi.spyOn(db.$client, 'unsafe');

			try {
				const performance = await previousPerformance.forSession(athlete.id, session);
				expect(Object.keys(performance.lastPerformed)).toHaveLength(5);
				expect(execute).toHaveBeenCalledTimes(2);
			} finally {
				execute.mockRestore();
			}
		}
	);
});
