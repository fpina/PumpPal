import { trainingQueries, trainingSessions, workoutBuilder } from '$lib/server/training';
import type { AthleteId } from '$lib/training/domain/athlete-id';
import type { WeightUnit } from '$lib/training/domain/set-performance';

/** Reps, load, and unit to record; null skips the Set Target and undefined leaves it planned. */
export type Result = [reps: number, weight: number | null, unit?: WeightUnit] | null | undefined;

async function prescribe(
	athleteId: AthleteId,
	date: string,
	exercises: { exerciseId: number; sets: number }[]
) {
	const created = await workoutBuilder.execute(athleteId, { type: 'create_prescription', date });
	if (!created.ok || created.command !== 'create_prescription') throw new Error('Setup failed.');

	for (const { exerciseId, sets } of exercises) {
		const added = await workoutBuilder.execute(athleteId, {
			type: 'add_prescription_exercise',
			prescriptionId: created.prescriptionId,
			exerciseId
		});
		if (!added.ok || added.command !== 'add_prescription_exercise') {
			throw new Error('Setup failed.');
		}
		for (let setNumber = 1; setNumber <= sets; setNumber++) {
			await workoutBuilder.execute(athleteId, {
				type: 'add_set_target',
				prescriptionExerciseId: added.prescriptionExerciseId,
				setNumber,
				reps: 8,
				weight: 100,
				weightUnit: 'kg'
			});
		}
	}
	return created.prescriptionId;
}

export async function loadTraining(athleteId: AthleteId, workoutId: number) {
	const session = await trainingQueries.get(athleteId, workoutId);
	if (!session) throw new Error('Session not found.');
	return session;
}

/** Performs each exercise's results in order, leaving the Training Session active. */
export async function train(
	athleteId: AthleteId,
	date: string,
	exercises: { exerciseId: number; results: Result[] }[]
) {
	const workoutId = await prescribe(
		athleteId,
		date,
		exercises.map(({ exerciseId, results }) => ({ exerciseId, sets: results.length }))
	);
	await trainingSessions.start(athleteId, workoutId);
	const session = await loadTraining(athleteId, workoutId);
	for (const [index, { results }] of exercises.entries()) {
		for (const [position, result] of results.entries()) {
			if (result === undefined) continue;
			const setTargetId = session.exercises[index].sets[position].id;
			if (result === null) {
				await trainingSessions.skipSetTarget(athleteId, workoutId, setTargetId);
				continue;
			}
			const [reps, weight, weightUnit = 'kg'] = result;
			await trainingSessions.activateSetTarget(athleteId, workoutId, setTargetId);
			const recorded = await trainingSessions.recordSetResult(athleteId, workoutId, {
				setTargetId,
				reps,
				weight,
				weightUnit
			});
			if (!recorded.ok) throw new Error('Setup failed.');
		}
	}
	return workoutId;
}
