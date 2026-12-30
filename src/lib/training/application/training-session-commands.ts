import type { AthleteId } from '../domain/athlete-id';
import { setPerformance, type WeightUnit } from '../domain/set-performance';
import {
	activateSetTarget,
	dismissRest,
	finish,
	recordSetResult,
	reopen,
	skipSetTarget,
	start,
	undoSetResult,
	type SessionDecision,
	type SessionRejection,
	type TrainingSession
} from '../domain/training-session';
import type { Clock, TrainingUnitOfWork } from './ports';

export interface RecordSetResultCommand {
	setTargetId: number;
	reps: number;
	weight?: number | null;
	weightUnit: WeightUnit;
}

export type TransitionOutcome<T extends string = string> =
	| { ok: true; transition: T }
	| { ok: false; code: SessionRejection };

export function createTrainingSessionCommands(unitOfWork: TrainingUnitOfWork, now: Clock) {
	/** Loads the session, applies one domain transition, and stores what it decided. */
	function transition<T extends string>(
		athleteId: AthleteId,
		prescriptionId: number,
		decide: (session: TrainingSession, at: Date) => SessionDecision<T>
	): Promise<TransitionOutcome<T>> {
		return unitOfWork(async ({ sessions }) => {
			const session = await sessions.lock(athleteId, prescriptionId);
			if (!session) return { ok: false, code: 'not_found' };
			// Read after the lock is held, so waiting for another command cannot reorder instants.
			const decision = decide(session, now());
			if (!decision.ok) return decision;
			if (decision.session !== session) {
				await sessions.save(prescriptionId, session, decision.session);
			}
			return { ok: true, transition: decision.transition };
		});
	}

	return {
		start: (athleteId: AthleteId, prescriptionId: number) =>
			transition(athleteId, prescriptionId, start),

		finish: (athleteId: AthleteId, prescriptionId: number) =>
			transition(athleteId, prescriptionId, finish),

		reopen: (athleteId: AthleteId, prescriptionId: number) =>
			transition(athleteId, prescriptionId, reopen),

		activateSetTarget: (athleteId: AthleteId, prescriptionId: number, setTargetId: number) =>
			transition(athleteId, prescriptionId, (session, at) =>
				activateSetTarget(session, setTargetId, at)
			),

		recordSetResult: (
			athleteId: AthleteId,
			prescriptionId: number,
			{ setTargetId, reps, weight, weightUnit }: RecordSetResultCommand
		) =>
			transition(athleteId, prescriptionId, (session, at) =>
				recordSetResult(session, setTargetId, setPerformance(reps, weight, weightUnit), at)
			),

		skipSetTarget: (athleteId: AthleteId, prescriptionId: number, setTargetId: number) =>
			transition(athleteId, prescriptionId, (session) => skipSetTarget(session, setTargetId)),

		undoSetResult: (athleteId: AthleteId, prescriptionId: number, setTargetId: number) =>
			transition(athleteId, prescriptionId, (session) => undoSetResult(session, setTargetId)),

		dismissRest: (athleteId: AthleteId, prescriptionId: number) =>
			transition(athleteId, prescriptionId, dismissRest)
	};
}
