import type { AthleteId } from '$lib/training/domain/athlete-id';
import { describe, expect } from 'vitest';
import { databaseTest } from '../../../../tests/harness/integration';
import { loadTraining, train, type Result } from '../../../../tests/harness/training';
import { targetSuggestions, trainingSessions, workoutBuilder } from '.';

/** The harness prescribes 8 × 100 kg for every set. */
async function finish(athleteId: AthleteId, date: string, exerciseId: number, results: Result[]) {
	const workoutId = await train(athleteId, date, [{ exerciseId, results }]);
	await trainingSessions.finish(athleteId, workoutId);
	return workoutId;
}

const hit: Result[] = [
	[8, 100],
	[8, 100]
];

describe('Target Suggestions', () => {
	databaseTest('build on finished sessions of the Athlete who asks', async ({ harness }) => {
		const [athlete, other] = [await harness.athlete(), await harness.athlete()];
		const squat = await harness.catalogExercise();
		const bench = await harness.catalogExercise();
		await finish(athlete.id, '2026-07-06', squat.id, hit);
		await finish(athlete.id, '2026-07-08', squat.id, hit);
		await finish(other.id, '2026-07-07', bench.id, hit);
		await finish(other.id, '2026-07-08', bench.id, hit);
		// Neither the session in progress nor its missed reps count yet.
		await train(athlete.id, '2026-07-10', [{ exerciseId: squat.id, results: [[2, 100]] }]);

		const plan = {
			date: '2026-07-13',
			exercises: [{ exercise: squat }, { exercise: squat }, { exercise: bench }]
		};
		expect(await targetSuggestions.forPrescription(athlete.id, plan)).toEqual({
			[squat.id]: {
				kind: 'increase',
				target: { reps: 8, weight: 102.5, weightUnit: 'kg' },
				setCount: 2,
				reason: { code: 'reached_load', sessions: 2, weight: 100, weightUnit: 'kg' }
			},
			[bench.id]: {
				kind: 'none',
				reason: expect.objectContaining({ code: 'too_few_sessions', sessions: 0 })
			}
		});
	});

	databaseTest('see skipped and unattempted sets as falling short', async ({ harness }) => {
		const athlete = await harness.athlete();
		const squat = await harness.catalogExercise();
		await finish(athlete.id, '2026-07-06', squat.id, [[8, 100], null]);
		await finish(athlete.id, '2026-07-08', squat.id, [[8, 100], undefined]);

		const suggestions = await targetSuggestions.forPrescription(athlete.id, {
			date: '2026-07-08',
			exercises: [{ exercise: squat }]
		});
		expect(suggestions[squat.id]).toMatchObject({ kind: 'back_off', target: { weight: 90 } });
	});

	databaseTest(
		'can be accepted into a repeated workout, by its owner only',
		async ({ harness }) => {
			const [athlete, other] = [await harness.athlete(), await harness.athlete()];
			const squat = await harness.catalogExercise();
			const source = await finish(athlete.id, '2026-07-06', squat.id, hit);
			const repeated = await workoutBuilder.execute(athlete.id, {
				type: 'repeat_prescription',
				prescriptionId: source,
				repeatToken: crypto.randomUUID(),
				date: '2026-07-13'
			});
			if (!repeated.ok) throw new Error('Setup failed.');
			const before = await loadTraining(athlete.id, repeated.prescriptionId);
			const command = {
				type: 'set_working_target' as const,
				prescriptionExerciseId: before.exercises[0].id,
				reps: 8,
				weight: 102.5,
				weightUnit: 'kg' as const,
				setCount: 2
			};

			expect(await workoutBuilder.execute(other.id, command)).toEqual({
				ok: false,
				code: 'not_found'
			});
			expect((await workoutBuilder.execute(athlete.id, command)).ok).toBe(true);
			const after = await loadTraining(athlete.id, repeated.prescriptionId);
			expect(after.exercises[0].sets.map(({ id, weight }) => ({ id, weight }))).toEqual(
				before.exercises[0].sets.map(({ id }) => ({ id, weight: 102.5 }))
			);
			expect((await loadTraining(athlete.id, source)).exercises[0].sets[0].weight).toBe(100);
		}
	);
});
