import {
	exercise,
	prescriptionExercise,
	setTarget,
	trainingSession,
	workoutPrescription
} from '$lib/server/db/schema';
import { and, asc, count, desc, eq, exists, isNull, max, notExists, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type {
	CatalogEntry,
	PrescriptionSummary,
	RepeatableWorkout,
	SetDefaults,
	TrainingView
} from '../../application/read-models';
import type { AthleteId } from '../../domain/athlete-id';
import {
	activeSince,
	sessionCapabilities,
	setProgressCapabilities,
	type SessionLifecycle
} from '../../domain/training-session';
import {
	canDeletePrescription,
	canEditPrescription,
	canEditSetTarget,
	canRemoveExercise
} from '../../domain/workout-prescription';
import type { Database } from './database';
import { trainingGraph } from './graph';
import { toFacts, toSession } from './mappers';

export function trainingQueries(database: Database) {
	return {
		/** The newest prescriptions first, or every one whose Training Session is active. */
		async listPrescriptions(
			athleteId: AthleteId,
			{ limit, activeOnly = false }: { limit?: number; activeOnly?: boolean } = {}
		): Promise<PrescriptionSummary[]> {
			const query = database
				.select({
					id: workoutPrescription.id,
					name: workoutPrescription.name,
					date: workoutPrescription.date,
					notes: workoutPrescription.notes,
					lifecycle: sql<SessionLifecycle>`coalesce(${trainingSession.lifecycle}, 'planned')`
				})
				.from(workoutPrescription)
				.leftJoin(trainingSession, eq(trainingSession.prescriptionId, workoutPrescription.id))
				.where(
					and(
						eq(workoutPrescription.athleteId, athleteId),
						activeOnly ? eq(trainingSession.lifecycle, 'active') : undefined
					)
				)
				.orderBy(desc(workoutPrescription.date), desc(workoutPrescription.id));
			return limit === undefined ? query : query.limit(limit);
		},

		/**
		 * The workouts trained last, newest first, each only once however often it was repeated. An
		 * Athlete knows a workout by its name, or by its exercises when it has none.
		 */
		async listRepeatable(athleteId: AthleteId, limit: number): Promise<RepeatableWorkout[]> {
			const exercises = sql<string[]>`array(
				select ${exercise.name} from ${prescriptionExercise}
				inner join ${exercise} on ${exercise.id} = ${prescriptionExercise.exerciseId}
				where ${prescriptionExercise.prescriptionId} = ${workoutPrescription.id}
				order by ${prescriptionExercise.position}
			)`;
			const identity = sql`coalesce(
				nullif(lower(btrim(${workoutPrescription.name})), ''),
				${exercises}::text
			)`;
			const latest = database
				.selectDistinctOn([identity], {
					id: workoutPrescription.id,
					name: workoutPrescription.name,
					date: workoutPrescription.date,
					exercises: exercises.as('exercises'),
					startedAt: trainingSession.startedAt
				})
				.from(workoutPrescription)
				.innerJoin(trainingSession, eq(trainingSession.prescriptionId, workoutPrescription.id))
				.where(
					and(
						eq(workoutPrescription.athleteId, athleteId),
						eq(trainingSession.lifecycle, 'finished'),
						// Without a Set Target there is nothing to do again.
						exists(
							database
								.select({ id: setTarget.id })
								.from(setTarget)
								.innerJoin(
									prescriptionExercise,
									eq(prescriptionExercise.id, setTarget.prescriptionExerciseId)
								)
								.where(eq(prescriptionExercise.prescriptionId, workoutPrescription.id))
						)
					)
				)
				.orderBy(identity, desc(trainingSession.startedAt), desc(workoutPrescription.id))
				.as('latest');
			return database
				.select({
					id: latest.id,
					name: latest.name,
					date: latest.date,
					exercises: latest.exercises
				})
				.from(latest)
				.orderBy(desc(latest.startedAt), desc(latest.id))
				.limit(limit);
		},

		/**
		 * A workout on that day that the Athlete opened and left without adding anything, so that
		 * starting a new one again does not pile up empty workouts.
		 */
		async findBlank(athleteId: AthleteId, date: string): Promise<number | null> {
			const [blank] = await database
				.select({ id: workoutPrescription.id })
				.from(workoutPrescription)
				.leftJoin(
					prescriptionExercise,
					eq(prescriptionExercise.prescriptionId, workoutPrescription.id)
				)
				.leftJoin(trainingSession, eq(trainingSession.prescriptionId, workoutPrescription.id))
				.where(
					and(
						eq(workoutPrescription.athleteId, athleteId),
						eq(workoutPrescription.date, date),
						isNull(workoutPrescription.name),
						isNull(workoutPrescription.notes),
						isNull(prescriptionExercise.id),
						isNull(trainingSession.id)
					)
				)
				.orderBy(desc(workoutPrescription.id))
				.limit(1);
			return blank?.id ?? null;
		},

		async countPrescriptions(athleteId: AthleteId): Promise<number> {
			const [{ total }] = await database
				.select({ total: count() })
				.from(workoutPrescription)
				.where(eq(workoutPrescription.athleteId, athleteId));
			return total;
		},

		/** What the Athlete used last comes first, then the shared catalog from popular to rare. */
		async listAvailableExercises(athleteId: AthleteId): Promise<CatalogEntry[]> {
			const own = alias(exercise, 'own');
			const used = database
				.select({
					exerciseId: prescriptionExercise.exerciseId,
					last: max(prescriptionExercise.id).as('last')
				})
				.from(prescriptionExercise)
				.innerJoin(
					workoutPrescription,
					eq(workoutPrescription.id, prescriptionExercise.prescriptionId)
				)
				.where(eq(workoutPrescription.athleteId, athleteId))
				.groupBy(prescriptionExercise.exerciseId)
				.as('used');
			return database
				.select({ id: exercise.id, name: exercise.name, muscleGroup: exercise.muscleGroup })
				.from(exercise)
				.leftJoin(used, eq(used.exerciseId, exercise.id))
				.where(
					or(
						eq(exercise.ownerId, athleteId),
						and(
							isNull(exercise.ownerId),
							// Two entries with one name would split the Athlete's history.
							notExists(
								database
									.select({ id: own.id })
									.from(own)
									.where(
										and(eq(own.ownerId, athleteId), eq(own.normalizedName, exercise.normalizedName))
									)
							)
						)
					)
				)
				.orderBy(sql`${used.last} desc nulls last`, asc(exercise.id));
		},

		/** The unit and rest that the Athlete planned last, because most people keep to one of each. */
		async newestSetTarget(athleteId: AthleteId): Promise<SetDefaults | null> {
			const [newest] = await database
				.select({ weightUnit: setTarget.weightUnit, restSeconds: setTarget.restSeconds })
				.from(setTarget)
				.innerJoin(
					prescriptionExercise,
					eq(prescriptionExercise.id, setTarget.prescriptionExerciseId)
				)
				.innerJoin(
					workoutPrescription,
					eq(workoutPrescription.id, prescriptionExercise.prescriptionId)
				)
				.where(eq(workoutPrescription.athleteId, athleteId))
				.orderBy(desc(workoutPrescription.id), desc(setTarget.id))
				.limit(1);
			return newest ?? null;
		},

		/** Returns null when nothing matches or another Athlete owns it. */
		async get(athleteId: AthleteId, prescriptionId: number): Promise<TrainingView | null> {
			const row = await database.query.workoutPrescription.findFirst({
				where: and(
					eq(workoutPrescription.id, prescriptionId),
					eq(workoutPrescription.athleteId, athleteId)
				),
				with: trainingGraph
			});
			if (!row) return null;

			const session = toSession(row, row.session);
			const facts = toFacts(row.session);
			const progress = new Map(session.sets.map((entry) => [entry.setTargetId, entry]));
			return {
				id: row.id,
				name: row.name,
				date: row.date,
				notes: row.notes,
				lifecycle: session.lifecycle,
				startedAt: session.startedAt,
				activeSince: activeSince(session),
				finishedAt: session.finishedAt,
				durationSeconds: session.durationSeconds,
				restEndsAt: session.restEndsAt,
				segmentCount: session.segments.length,
				exercises: row.exercises.map((entry) => ({
					id: entry.id,
					position: entry.position,
					notes: entry.notes,
					exercise: {
						id: entry.exercise.id,
						name: entry.exercise.name,
						muscleGroup: entry.exercise.muscleGroup
					},
					sets: entry.targets.map((target) => {
						const entryProgress = progress.get(target.id)!;
						return {
							id: target.id,
							setNumber: target.setNumber,
							reps: target.reps,
							weight: target.weight,
							weightUnit: target.weightUnit,
							restSeconds: target.restSeconds,
							state: entryProgress.state,
							result: entryProgress.result,
							capabilities: {
								...setProgressCapabilities(session, entryProgress),
								canEdit: canEditSetTarget(facts, target.id)
							}
						};
					}),
					capabilities: {
						canRemove: canRemoveExercise(
							facts,
							entry.targets.map(({ id }) => id)
						)
					}
				})),
				capabilities: {
					...sessionCapabilities(session.lifecycle),
					canEditPrescription: canEditPrescription(facts),
					canDeletePrescription: canDeletePrescription(facts)
				}
			};
		}
	};
}
