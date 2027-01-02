import { setProgress, setResult, trainingSegment, trainingSession } from '$lib/server/db/schema';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { TrainingSessionStore } from '../../application/ports';
import type { TrainingSession } from '../../domain/training-session';
import type { Transaction } from './database';
import { readTrainingGraph } from './graph';
import { toSession } from './mappers';
import { lockPrescription } from './workout-prescription-store';

function sessionValues({ lifecycle, startedAt, finishedAt, restEndsAt }: TrainingSession) {
	if (lifecycle === 'planned' || !startedAt) {
		throw new Error('A Training Session is stored only once it has started.');
	}
	return { lifecycle, startedAt, finishedAt, restEndsAt };
}

export function trainingSessionStore(tx: Transaction): TrainingSessionStore {
	return {
		async lock(athleteId, prescriptionId) {
			if (!(await lockPrescription(tx, athleteId, prescriptionId))) return null;
			const row = await readTrainingGraph(tx, prescriptionId);
			return row && toSession(row, row.session);
		},

		async save(prescriptionId, previous, next) {
			const values = sessionValues(next);
			const [{ id }] =
				previous.lifecycle === 'planned'
					? await tx
							.insert(trainingSession)
							.values({ prescriptionId, ...values })
							.returning({ id: trainingSession.id })
					: await tx
							.update(trainingSession)
							.set(values)
							.where(eq(trainingSession.prescriptionId, prescriptionId))
							.returning({ id: trainingSession.id });
			await saveSegments(tx, id, previous, next);
			await saveProgress(tx, id, previous, next);
		}
	};
}

/** Segments are append-only: the open one may close, and one may be added. */
async function saveSegments(
	tx: Transaction,
	trainingSessionId: number,
	previous: TrainingSession,
	next: TrainingSession
) {
	const index = previous.segments.findIndex(({ finishedAt }) => finishedAt === null);
	const closed = index >= 0 ? next.segments[index] : null;
	if (closed?.finishedAt) {
		await tx
			.update(trainingSegment)
			.set({ finishedAt: closed.finishedAt, durationSeconds: closed.durationSeconds })
			.where(
				and(
					eq(trainingSegment.trainingSessionId, trainingSessionId),
					isNull(trainingSegment.finishedAt)
				)
			);
	}
	const added = next.segments.slice(previous.segments.length);
	if (added.length > 0) {
		await tx
			.insert(trainingSegment)
			.values(added.map((segment) => ({ trainingSessionId, ...segment })));
	}
}

async function saveProgress(
	tx: Transaction,
	trainingSessionId: number,
	previous: TrainingSession,
	next: TrainingSession
) {
	const changed = next.sets.filter(({ state }, index) => state !== previous.sets[index].state);
	const inSession = eq(setProgress.trainingSessionId, trainingSessionId);

	// Before anything is activated, because only one Set Target may be active at a time.
	const planned = changed.filter(({ state }) => state === 'planned');
	if (planned.length > 0) {
		await tx.delete(setProgress).where(
			and(
				inSession,
				inArray(
					setProgress.setTargetId,
					planned.map(({ setTargetId }) => setTargetId)
				)
			)
		);
	}
	const recorded = new Set(
		previous.sets.filter(({ result }) => result).map(({ setTargetId }) => setTargetId)
	);
	for (const { setTargetId, state, result } of changed) {
		if (state === 'planned') continue;
		const [{ id }] = await tx
			.insert(setProgress)
			.values({ trainingSessionId, setTargetId, state })
			.onConflictDoUpdate({
				target: [setProgress.trainingSessionId, setProgress.setTargetId],
				set: { state }
			})
			.returning({ id: setProgress.id });
		if (recorded.has(setTargetId)) {
			await tx.delete(setResult).where(eq(setResult.setProgressId, id));
		}
		if (result) await tx.insert(setResult).values({ setProgressId: id, ...result });
	}
}
