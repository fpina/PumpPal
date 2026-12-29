import { db } from '$lib/server/db';
import { set, workout, workoutExercise, type WorkoutSetStatus } from '$lib/server/db/schema';
import {
	compareSetPerformance,
	personalBestKind,
	type PersonalBestKind,
	type SetComparison,
	type SetPerformance,
	type WeightUnit
} from '$lib/set-comparison';
import { and, desc, eq, gt, inArray, lt, max, ne } from 'drizzle-orm';

interface SessionSet {
	id: number;
	setNumber: number;
	status: WorkoutSetStatus;
	actualReps: number | null;
	actualWeight: number | null;
	actualWeightUnit: string | null;
	completedAt: Date | null;
}

export interface SessionToCompare {
	id: number;
	startedAt: Date | null;
	workoutExercises: { id: number; exerciseId: number; sets: SessionSet[] }[];
}

export interface SetPreviousPerformance {
	previous: SetPerformance | null;
	comparison: SetComparison | null;
	personalBest: PersonalBestKind | null;
}

export interface PreviousPerformance {
	/** The Workout Date each exercise was last performed, by exercise id. Absent without history. */
	lastPerformed: Record<number, string>;
	/** By Set Target id. */
	sets: Record<number, SetPreviousPerformance>;
}

function setResult(entry: Omit<SessionSet, 'id' | 'setNumber' | 'completedAt'>) {
	if (entry.status !== 'completed' || entry.actualReps === null) return null;
	return {
		reps: entry.actualReps,
		weight: entry.actualWeight,
		weightUnit: (entry.actualWeightUnit ?? 'kg') as WeightUnit
	} satisfies SetPerformance;
}

function groupBy<T>(entries: T[], key: (entry: T) => number) {
	const groups = new Map<number, T[]>();
	for (const entry of entries) {
		const group = groups.get(key(entry));
		if (group) group.push(entry);
		else groups.set(key(entry), [entry]);
	}
	return groups;
}

/** Every set of each exercise in the latest earlier session that has a Set Result for it. */
async function latestSessionSets(athleteId: string, exerciseIds: number[], before: Date) {
	const latest = db
		.selectDistinctOn([workoutExercise.exerciseId], {
			exerciseId: workoutExercise.exerciseId,
			workoutId: workout.id,
			date: workout.date
		})
		.from(workout)
		.innerJoin(workoutExercise, eq(workoutExercise.workoutId, workout.id))
		.innerJoin(set, eq(set.workoutExerciseId, workoutExercise.id))
		.where(
			and(
				eq(workout.userId, athleteId),
				lt(workout.startedAt, before),
				inArray(workoutExercise.exerciseId, exerciseIds),
				eq(set.status, 'completed')
			)
		)
		.orderBy(workoutExercise.exerciseId, desc(workout.startedAt), desc(workout.id))
		.as('latest');

	return db
		.select({
			exerciseId: latest.exerciseId,
			date: latest.date,
			workoutExerciseId: workoutExercise.id,
			setNumber: set.setNumber,
			status: set.status,
			actualReps: set.actualReps,
			actualWeight: set.actualWeight,
			actualWeightUnit: set.actualWeightUnit
		})
		.from(latest)
		.innerJoin(
			workoutExercise,
			and(
				eq(workoutExercise.workoutId, latest.workoutId),
				eq(workoutExercise.exerciseId, latest.exerciseId)
			)
		)
		.innerJoin(set, eq(set.workoutExerciseId, workoutExercise.id))
		.orderBy(workoutExercise.order, set.setNumber);
}

/** The most reps ever performed at each load, which is all a Personal Best depends on. */
async function bestRepsByLoad(
	athleteId: string,
	sessionId: number,
	exerciseIds: number[],
	before: Date
) {
	return db
		.select({
			exerciseId: workoutExercise.exerciseId,
			reps: max(set.actualReps),
			weight: set.actualWeight,
			weightUnit: set.actualWeightUnit
		})
		.from(workout)
		.innerJoin(workoutExercise, eq(workoutExercise.workoutId, workout.id))
		.innerJoin(set, eq(set.workoutExerciseId, workoutExercise.id))
		.where(
			and(
				eq(workout.userId, athleteId),
				ne(workout.id, sessionId),
				lt(workout.startedAt, before),
				inArray(workoutExercise.exerciseId, exerciseIds),
				eq(set.status, 'completed'),
				gt(set.actualReps, 0)
			)
		)
		.groupBy(workoutExercise.exerciseId, set.actualWeight, set.actualWeightUnit);
}

export const previousPerformance = {
	/**
	 * Compares a Training Session with what the Athlete performed before it started. Sets are matched
	 * by set number; when an exercise appears more than once, its first appearance is matched with the
	 * first, its second with the second, and so on.
	 */
	async forSession(athleteId: string, session: SessionToCompare): Promise<PreviousPerformance> {
		const result: PreviousPerformance = { lastPerformed: {}, sets: {} };
		const exerciseIds = [...new Set(session.workoutExercises.map((entry) => entry.exerciseId))];
		if (exerciseIds.length === 0) return result;

		const before = session.startedAt ?? new Date();
		const [latestSets, bestReps] = await Promise.all([
			latestSessionSets(athleteId, exerciseIds, before),
			bestRepsByLoad(athleteId, session.id, exerciseIds, before)
		]);
		const latestByExercise = groupBy(latestSets, (entry) => entry.exerciseId);
		const bestsByExercise = groupBy(bestReps, (entry) => entry.exerciseId);

		for (const exerciseId of exerciseIds) {
			const latest = latestByExercise.get(exerciseId) ?? [];
			if (latest.length > 0) result.lastPerformed[exerciseId] = latest[0].date;
			const previousAppearances = [...groupBy(latest, (entry) => entry.workoutExerciseId).values()];
			const bests = (bestsByExercise.get(exerciseId) ?? []).map(
				(entry): SetPerformance => ({
					reps: entry.reps ?? 0,
					weight: entry.weight,
					weightUnit: (entry.weightUnit ?? 'kg') as WeightUnit
				})
			);
			const appearances = session.workoutExercises.filter(
				(entry) => entry.exerciseId === exerciseId
			);
			const sessionSets = appearances.flatMap((entry) => entry.sets);

			appearances.forEach((appearance, index) => {
				for (const target of appearance.sets) {
					const match = previousAppearances[index]?.find(
						(entry) => entry.setNumber === target.setNumber
					);
					const previous = match ? setResult(match) : null;
					const now = setResult(target);
					// A set must also beat today's earlier sets, so a repeated best is announced once.
					const earlierToday = sessionSets
						.filter(
							(entry) =>
								entry.id !== target.id &&
								entry.completedAt &&
								target.completedAt &&
								entry.completedAt < target.completedAt
						)
						.map(setResult)
						.filter((entry) => entry !== null);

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
