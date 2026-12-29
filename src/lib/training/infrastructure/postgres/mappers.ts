import type { WeightUnit } from '../../domain/set-performance';
import {
	plannedSession,
	type SetProgress,
	type TrainingSession
} from '../../domain/training-session';
import type { TrainingFacts, WorkoutPrescription } from '../../domain/workout-prescription';

export interface PrescriptionRow {
	name: string | null;
	date: string;
	notes: string | null;
	exercises: {
		id: number;
		exerciseId: number;
		notes: string | null;
		targets: SetTargetRow[];
	}[];
}

interface SetTargetRow {
	id: number;
	reps: number;
	weight: number | null;
	weightUnit: WeightUnit;
	restSeconds: number | null;
}

export interface SessionRow {
	lifecycle: 'active' | 'finished';
	startedAt: Date;
	finishedAt: Date | null;
	restEndsAt: Date | null;
	segments: { startedAt: Date; finishedAt: Date | null; durationSeconds: number | null }[];
	progress: {
		setTargetId: number;
		state: 'active' | 'completed' | 'skipped';
		result: {
			reps: number;
			weight: number | null;
			weightUnit: WeightUnit;
			completedAt: Date;
		} | null;
	}[];
}

export function toPrescription(row: PrescriptionRow): WorkoutPrescription {
	return {
		name: row.name,
		date: row.date,
		notes: row.notes,
		exercises: row.exercises.map((entry) => ({
			id: entry.id,
			exerciseId: entry.exerciseId,
			notes: entry.notes,
			targets: entry.targets.map(({ id, reps, weight, weightUnit, restSeconds }) => ({
				id,
				reps,
				weight,
				weightUnit,
				restSeconds
			}))
		}))
	};
}

function toSetProgress(planned: SetProgress, row: SessionRow['progress'][number] | undefined) {
	if (!row) return planned;
	if ((row.state === 'completed') !== (row.result !== null)) {
		throw new Error('A Set Target must be completed exactly when it has a Set Result.');
	}
	const { result } = row;
	return {
		...planned,
		state: row.state,
		result: result && {
			reps: result.reps,
			weight: result.weight,
			weightUnit: result.weightUnit,
			completedAt: result.completedAt
		}
	};
}

/** Reads a stored session, or a planned one when the prescription was never started. */
export function toSession(
	prescription: PrescriptionRow,
	session: SessionRow | null
): TrainingSession {
	const planned = plannedSession(
		prescription.exercises.flatMap(({ targets }) =>
			targets.map(({ id, restSeconds }) => ({ setTargetId: id, restSeconds }))
		)
	);
	if (!session) return planned;

	const progress = new Map(session.progress.map((entry) => [entry.setTargetId, entry]));
	return {
		lifecycle: session.lifecycle,
		startedAt: session.startedAt,
		finishedAt: session.finishedAt,
		restEndsAt: session.restEndsAt,
		durationSeconds: session.segments.reduce(
			(total, { durationSeconds }) => total + (durationSeconds ?? 0),
			0
		),
		segments: session.segments.map(({ startedAt, finishedAt, durationSeconds }) => ({
			startedAt,
			finishedAt,
			durationSeconds
		})),
		sets: planned.sets.map((entry) => toSetProgress(entry, progress.get(entry.setTargetId)))
	};
}

export function toFacts(session: SessionRow | null): TrainingFacts {
	return {
		everFinished: session?.finishedAt != null,
		performedTargetIds: new Set(
			(session?.progress ?? [])
				.filter(({ state }) => state === 'completed')
				.map(({ setTargetId }) => setTargetId)
		)
	};
}
