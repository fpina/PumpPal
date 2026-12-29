import {
	prescriptionExercise,
	setProgress,
	setResult,
	setTarget,
	trainingSession,
	workoutPrescription
} from '$lib/server/db/schema';
import { and, asc, desc, eq, gte, inArray, lte } from 'drizzle-orm';
import type { PrescriptionToPlan, TargetSuggestions } from '../../application/read-models';
import type { AthleteId } from '../../domain/athlete-id';
import { addDays } from '../../domain/calendar';
import {
	suggestTarget,
	type AttemptedSession,
	type ProgressionPolicy
} from '../../domain/target-suggestion';
import type { Database } from './database';

export function targetSuggestionQueries(database: Database, policy: ProgressionPolicy) {
	return {
		/** Suggests a target for every exercise of a prescription from its recent finished sessions. */
		async forPrescription(
			athleteId: AthleteId,
			{ date, exercises }: PrescriptionToPlan
		): Promise<TargetSuggestions> {
			const exerciseIds = [...new Set(exercises.map(({ exercise }) => exercise.id))];
			if (exerciseIds.length === 0) return {};

			const rows = await database
				.select({
					exerciseId: prescriptionExercise.exerciseId,
					sessionId: trainingSession.id,
					date: workoutPrescription.date,
					target: {
						reps: setTarget.reps,
						weight: setTarget.weight,
						weightUnit: setTarget.weightUnit
					},
					result: {
						reps: setResult.reps,
						weight: setResult.weight,
						weightUnit: setResult.weightUnit
					}
				})
				.from(trainingSession)
				.innerJoin(workoutPrescription, eq(workoutPrescription.id, trainingSession.prescriptionId))
				.innerJoin(
					prescriptionExercise,
					eq(prescriptionExercise.prescriptionId, workoutPrescription.id)
				)
				.innerJoin(setTarget, eq(setTarget.prescriptionExerciseId, prescriptionExercise.id))
				.leftJoin(setProgress, eq(setProgress.setTargetId, setTarget.id))
				.leftJoin(setResult, eq(setResult.setProgressId, setProgress.id))
				.where(
					and(
						eq(workoutPrescription.athleteId, athleteId),
						eq(trainingSession.lifecycle, 'finished'),
						inArray(prescriptionExercise.exerciseId, exerciseIds),
						gte(workoutPrescription.date, addDays(date, -policy.recentDays)),
						lte(workoutPrescription.date, date)
					)
				)
				.orderBy(
					desc(trainingSession.startedAt),
					desc(trainingSession.id),
					asc(prescriptionExercise.position),
					asc(setTarget.setNumber)
				);

			return Object.fromEntries(
				exerciseIds.map((exerciseId) => {
					const sessions = new Map<number, AttemptedSession>();
					for (const row of rows) {
						if (row.exerciseId !== exerciseId) continue;
						const session = sessions.get(row.sessionId) ?? { date: row.date, sets: [] };
						session.sets.push({ target: row.target, result: row.result });
						sessions.set(row.sessionId, session);
					}
					return [exerciseId, suggestTarget([...sessions.values()], date, policy)];
				})
			);
		}
	};
}
