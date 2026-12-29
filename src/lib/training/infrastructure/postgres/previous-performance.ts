import {
	prescriptionExercise,
	setProgress,
	setResult,
	setTarget,
	trainingSession,
	workoutPrescription
} from '$lib/server/db/schema';
import { and, desc, eq, gt, inArray, lt, max, ne } from 'drizzle-orm';
import type { PreviousPerformance, SessionToCompare } from '../../application/read-models';
import type { AthleteId } from '../../domain/athlete-id';
import {
	compareSetPerformance,
	personalBestKind,
	type SetPerformance
} from '../../domain/set-performance';
import type { Database } from './database';

function groupBy<T>(entries: T[], key: (entry: T) => number) {
	const groups = new Map<number, T[]>();
	for (const entry of entries) {
		const group = groups.get(key(entry));
		if (group) group.push(entry);
		else groups.set(key(entry), [entry]);
	}
	return groups;
}

/** Every completed set of each exercise in the latest earlier session that has one for it. */
async function latestSessionSets(
	database: Database,
	athleteId: AthleteId,
	exerciseIds: number[],
	before: Date
) {
	const latest = database
		.selectDistinctOn([prescriptionExercise.exerciseId], {
			exerciseId: prescriptionExercise.exerciseId,
			prescriptionId: workoutPrescription.id,
			date: workoutPrescription.date
		})
		.from(setResult)
		.innerJoin(setProgress, eq(setProgress.id, setResult.setProgressId))
		.innerJoin(trainingSession, eq(trainingSession.id, setProgress.trainingSessionId))
		.innerJoin(workoutPrescription, eq(workoutPrescription.id, trainingSession.prescriptionId))
		.innerJoin(setTarget, eq(setTarget.id, setProgress.setTargetId))
		.innerJoin(prescriptionExercise, eq(prescriptionExercise.id, setTarget.prescriptionExerciseId))
		.where(
			and(
				eq(workoutPrescription.athleteId, athleteId),
				lt(trainingSession.startedAt, before),
				inArray(prescriptionExercise.exerciseId, exerciseIds)
			)
		)
		.orderBy(
			prescriptionExercise.exerciseId,
			desc(trainingSession.startedAt),
			desc(trainingSession.id)
		)
		.as('latest');

	// Appearances without a result still count, so later ones keep their place.
	return database
		.select({
			exerciseId: latest.exerciseId,
			date: latest.date,
			prescriptionExerciseId: prescriptionExercise.id,
			setNumber: setTarget.setNumber,
			result: {
				reps: setResult.reps,
				weight: setResult.weight,
				weightUnit: setResult.weightUnit
			}
		})
		.from(latest)
		.innerJoin(
			prescriptionExercise,
			and(
				eq(prescriptionExercise.prescriptionId, latest.prescriptionId),
				eq(prescriptionExercise.exerciseId, latest.exerciseId)
			)
		)
		.innerJoin(setTarget, eq(setTarget.prescriptionExerciseId, prescriptionExercise.id))
		.leftJoin(setProgress, eq(setProgress.setTargetId, setTarget.id))
		.leftJoin(setResult, eq(setResult.setProgressId, setProgress.id))
		.orderBy(prescriptionExercise.position, setTarget.setNumber);
}

/** The most reps ever performed at each load, which is all a Personal Best depends on. */
async function bestRepsByLoad(
	database: Database,
	athleteId: AthleteId,
	prescriptionId: number,
	exerciseIds: number[],
	before: Date
) {
	return database
		.select({
			exerciseId: prescriptionExercise.exerciseId,
			reps: max(setResult.reps),
			weight: setResult.weight,
			weightUnit: setResult.weightUnit
		})
		.from(setResult)
		.innerJoin(setProgress, eq(setProgress.id, setResult.setProgressId))
		.innerJoin(trainingSession, eq(trainingSession.id, setProgress.trainingSessionId))
		.innerJoin(workoutPrescription, eq(workoutPrescription.id, trainingSession.prescriptionId))
		.innerJoin(setTarget, eq(setTarget.id, setProgress.setTargetId))
		.innerJoin(prescriptionExercise, eq(prescriptionExercise.id, setTarget.prescriptionExerciseId))
		.where(
			and(
				eq(workoutPrescription.athleteId, athleteId),
				ne(workoutPrescription.id, prescriptionId),
				lt(trainingSession.startedAt, before),
				inArray(prescriptionExercise.exerciseId, exerciseIds),
				gt(setResult.reps, 0)
			)
		)
		.groupBy(prescriptionExercise.exerciseId, setResult.weight, setResult.weightUnit);
}

export function previousPerformanceQueries(database: Database) {
	return {
		/**
		 * Compares a Training Session with what the Athlete performed before it started. Sets are matched
		 * by set number; when an exercise appears more than once, its first appearance is matched with the
		 * first, its second with the second, and so on.
		 */
		async forSession(
			athleteId: AthleteId,
			session: SessionToCompare
		): Promise<PreviousPerformance> {
			const result: PreviousPerformance = { lastPerformed: {}, sets: {} };
			const exerciseIds = [...new Set(session.exercises.map((entry) => entry.exercise.id))];
			if (exerciseIds.length === 0) return result;

			const before = session.startedAt ?? new Date();
			const [latestSets, bestReps] = await Promise.all([
				latestSessionSets(database, athleteId, exerciseIds, before),
				bestRepsByLoad(database, athleteId, session.id, exerciseIds, before)
			]);
			const latestByExercise = groupBy(latestSets, (entry) => entry.exerciseId);
			const bestsByExercise = groupBy(bestReps, (entry) => entry.exerciseId);

			for (const exerciseId of exerciseIds) {
				const latest = latestByExercise.get(exerciseId) ?? [];
				if (latest.length > 0) result.lastPerformed[exerciseId] = latest[0].date;
				const previousAppearances = [
					...groupBy(latest, (entry) => entry.prescriptionExerciseId).values()
				];
				const bests = (bestsByExercise.get(exerciseId) ?? []).map(
					(entry): SetPerformance => ({
						reps: entry.reps ?? 0,
						weight: entry.weight,
						weightUnit: entry.weightUnit
					})
				);
				const appearances = session.exercises.filter((entry) => entry.exercise.id === exerciseId);
				const sessionSets = appearances.flatMap((entry) => entry.sets);

				appearances.forEach((appearance, index) => {
					for (const target of appearance.sets) {
						const match = previousAppearances[index]?.find(
							(entry) => entry.setNumber === target.setNumber
						);
						const previous = match?.result ?? null;
						const now = target.result;
						// A set must also beat today's earlier sets, so a repeated best is announced once.
						const earlierToday = sessionSets.flatMap((entry) =>
							entry.result && now && entry.result.completedAt < now.completedAt
								? [entry.result]
								: []
						);

						result.sets[target.id] = {
							previous,
							comparison: now && previous ? compareSetPerformance(now, previous) : null,
							personalBest:
								now && bests.length > 0 ? personalBestKind(now, [...bests, ...earlierToday]) : null
						};
					}
				});
			}
			return result;
		}
	};
}
