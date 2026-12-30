import { exercise, trainingSession, workoutPrescription } from '$lib/server/db/schema';
import { and, asc, count, desc, eq, isNull, or, sql } from 'drizzle-orm';
import type {
	CatalogEntry,
	PrescriptionSummary,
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

		async countPrescriptions(athleteId: AthleteId): Promise<number> {
			const [{ total }] = await database
				.select({ total: count() })
				.from(workoutPrescription)
				.where(eq(workoutPrescription.athleteId, athleteId));
			return total;
		},

		async listAvailableExercises(athleteId: AthleteId): Promise<CatalogEntry[]> {
			return database
				.select({ id: exercise.id, name: exercise.name, muscleGroup: exercise.muscleGroup })
				.from(exercise)
				.where(or(isNull(exercise.ownerId), eq(exercise.ownerId, athleteId)))
				.orderBy(asc(exercise.name));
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
