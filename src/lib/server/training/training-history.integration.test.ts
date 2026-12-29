import { describe, expect } from 'vitest';
import { databaseTest } from '../../../../tests/harness/integration';
import { train } from '../../../../tests/harness/training';
import { trainingHistory, trainingSessions } from '.';

describe('training history', () => {
	databaseTest('holds only recorded results of the Athlete who asks', async ({ harness }) => {
		const [athlete, other] = [await harness.athlete(), await harness.athlete()];
		const squat = await harness.catalogExercise('Squat');
		const bench = await harness.catalogExercise('Bench');
		const neverDone = await harness.catalogExercise('Deadlift');

		// Trained first, although its Workout Date is later.
		const finished = await train(athlete.id, '2026-07-08', [
			{ exerciseId: squat.id, results: [[8, 100], null, undefined, [5, 225, 'lb']] },
			{ exerciseId: neverDone.id, results: [null] }
		]);
		await trainingSessions.finish(athlete.id, finished);
		await train(athlete.id, '2026-07-06', [{ exerciseId: bench.id, results: [[12, null]] }]);
		await train(other.id, '2026-07-07', [{ exerciseId: squat.id, results: [[1, 300]] }]);

		const history = await trainingHistory.forAthlete(athlete.id);

		expect(history.sets).toMatchObject([
			{ exerciseId: squat.id, date: '2026-07-08', reps: 8, weight: 100, sessionFinished: true },
			{ exerciseId: squat.id, reps: 5, weight: 225, weightUnit: 'lb', sessionFinished: true },
			{ exerciseId: bench.id, date: '2026-07-06', reps: 12, weight: null, sessionFinished: false }
		]);
		expect(history.exercises.map(({ name }) => name)).toEqual(['Bench', 'Squat']);
	});

	databaseTest('is empty for an Athlete who has not trained', async ({ harness }) => {
		const athlete = await harness.athlete();
		expect(await trainingHistory.forAthlete(athlete.id)).toEqual({ sets: [], exercises: [] });
	});
});
