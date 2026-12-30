import {
	exercise,
	prescriptionExercise,
	setProgress,
	setResult,
	setTarget,
	trainingSession,
	workoutPrescription
} from '$lib/server/db/schema';
import { asc, eq, sql } from 'drizzle-orm';
import type { TrainingHistory } from '../../application/read-models';
import type { AthleteId } from '../../domain/athlete-id';
import type { Database } from './database';

export function trainingHistoryQueries(database: Database) {
	return {
		/** Every Set Result of one Athlete, oldest first, and the exercises they belong to. */
		async forAthlete(athleteId: AthleteId): Promise<TrainingHistory> {
			const sets = await database
				.select({
					exerciseId: prescriptionExercise.exerciseId,
					sessionId: trainingSession.id,
					sessionFinished: sql<boolean>`${trainingSession.lifecycle} = 'finished'`,
					date: workoutPrescription.date,
					reps: setResult.reps,
					weight: setResult.weight,
					weightUnit: setResult.weightUnit
				})
				.from(setResult)
				.innerJoin(setProgress, eq(setProgress.id, setResult.setProgressId))
				.innerJoin(trainingSession, eq(trainingSession.id, setProgress.trainingSessionId))
				.innerJoin(workoutPrescription, eq(workoutPrescription.id, trainingSession.prescriptionId))
				.innerJoin(setTarget, eq(setTarget.id, setProgress.setTargetId))
				.innerJoin(
					prescriptionExercise,
					eq(prescriptionExercise.id, setTarget.prescriptionExerciseId)
				)
				.where(eq(workoutPrescription.athleteId, athleteId))
				.orderBy(
					asc(trainingSession.startedAt),
					asc(trainingSession.id),
					asc(setResult.completedAt),
					asc(setResult.setProgressId)
				);

			const exercises = await database
				.selectDistinct({
					id: exercise.id,
					name: exercise.name,
					muscleGroup: exercise.muscleGroup
				})
				.from(exercise)
				.innerJoin(prescriptionExercise, eq(prescriptionExercise.exerciseId, exercise.id))
				.innerJoin(
					workoutPrescription,
					eq(workoutPrescription.id, prescriptionExercise.prescriptionId)
				)
				.where(eq(workoutPrescription.athleteId, athleteId))
				.orderBy(asc(exercise.name));

			const performed = new Set(sets.map(({ exerciseId }) => exerciseId));
			return { sets, exercises: exercises.filter(({ id }) => performed.has(id)) };
		}
	};
}
