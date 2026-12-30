import type { SetPerformance } from './set-performance';

export type SessionLifecycle = 'planned' | 'active' | 'finished';

/** Where one Set Target stands within one Training Session. */
export type SetProgressState = 'planned' | 'active' | 'completed' | 'skipped';

export interface SetResult extends SetPerformance {
	readonly completedAt: Date;
}

export interface SetProgress {
	readonly setTargetId: number;
	readonly restSeconds: number | null;
	readonly state: SetProgressState;
	readonly result: SetResult | null;
}

export interface TrainingSegment {
	readonly startedAt: Date;
	readonly finishedAt: Date | null;
	readonly durationSeconds: number | null;
}

/**
 * One Athlete's performance of a Workout Prescription. Values are immutable: every command returns
 * the resulting session, or says why it is not allowed.
 */
export interface TrainingSession {
	readonly lifecycle: SessionLifecycle;
	readonly startedAt: Date | null;
	/** The first finish. Reopening never rewrites it. */
	readonly finishedAt: Date | null;
	/** Active time of every closed Training Segment. */
	readonly durationSeconds: number;
	readonly restEndsAt: Date | null;
	readonly segments: readonly TrainingSegment[];
	readonly sets: readonly SetProgress[];
}

/** `already_recorded`: the Set Target has a Set Result, which nothing here may replace. */
export type SessionRejection = 'not_found' | 'invalid_transition' | 'already_recorded';

export type SessionDecision<T extends string> =
	| { ok: true; transition: T; session: TrainingSession }
	| { ok: false; code: SessionRejection };

const rejected = (code: SessionRejection) => ({ ok: false, code }) as const;

function accepted<T extends string>(transition: T, session: TrainingSession) {
	return { ok: true, transition, session } as const;
}

export function plannedSession(
	targets: readonly { setTargetId: number; restSeconds: number | null }[]
): TrainingSession {
	return {
		lifecycle: 'planned',
		startedAt: null,
		finishedAt: null,
		durationSeconds: 0,
		restEndsAt: null,
		segments: [],
		sets: targets.map((target) => ({ ...target, state: 'planned', result: null }))
	};
}

/** When the running Training Segment began, or null when the session is not active. */
export function activeSince(session: Pick<TrainingSession, 'segments'>) {
	return session.segments.find(({ finishedAt }) => finishedAt === null)?.startedAt ?? null;
}

const openSegment = (startedAt: Date): TrainingSegment => ({
	startedAt,
	finishedAt: null,
	durationSeconds: null
});

const returnActiveToPlanned = (sets: readonly SetProgress[]) =>
	sets.map((entry) => (entry.state === 'active' ? { ...entry, state: 'planned' as const } : entry));

function replaceSet(sets: readonly SetProgress[], replacement: SetProgress) {
	return sets.map((entry) => (entry.setTargetId === replacement.setTargetId ? replacement : entry));
}

export function start(session: TrainingSession, at: Date): SessionDecision<'started' | 'resumed'> {
	if (session.lifecycle === 'active') return accepted('resumed', session);
	if (session.lifecycle === 'finished') return rejected('invalid_transition');
	return accepted('started', {
		...session,
		lifecycle: 'active',
		startedAt: at,
		segments: [openSegment(at)]
	});
}

export function finish(session: TrainingSession, at: Date): SessionDecision<'finished'> {
	if (session.lifecycle !== 'active') return rejected('invalid_transition');
	const since = activeSince(session);
	if (!since) throw new Error('Active Training Session has no open Training Segment.');

	// A clock that moved backwards must not produce negative time.
	const finishedAt = new Date(Math.max(at.getTime(), since.getTime()));
	const durationSeconds = Math.floor((finishedAt.getTime() - since.getTime()) / 1000);
	return accepted('finished', {
		...session,
		lifecycle: 'finished',
		finishedAt: session.finishedAt ?? finishedAt,
		durationSeconds: session.durationSeconds + durationSeconds,
		restEndsAt: null,
		segments: session.segments.map((segment) =>
			segment.finishedAt === null ? { ...segment, finishedAt, durationSeconds } : segment
		),
		sets: returnActiveToPlanned(session.sets)
	});
}

export function reopen(session: TrainingSession, at: Date): SessionDecision<'reopened'> {
	if (session.lifecycle !== 'finished') return rejected('invalid_transition');
	return accepted('reopened', {
		...session,
		lifecycle: 'active',
		restEndsAt: null,
		segments: [...session.segments, openSegment(at)]
	});
}

function findSet(session: TrainingSession, setTargetId: number) {
	if (session.lifecycle !== 'active') return rejected('invalid_transition');
	const progress = session.sets.find((entry) => entry.setTargetId === setTargetId);
	return progress ? ({ ok: true, progress } as const) : rejected('not_found');
}

/** Starting a set after its rest is over also puts the rest away. An unfinished rest keeps running. */
export function activateSetTarget(
	session: TrainingSession,
	setTargetId: number,
	at: Date
): SessionDecision<'activated'> {
	const found = findSet(session, setTargetId);
	if (!found.ok) return found;
	if (found.progress.state === 'completed') return rejected('already_recorded');
	if (found.progress.state === 'active') return accepted('activated', session);
	return accepted('activated', {
		...session,
		restEndsAt: session.restEndsAt && session.restEndsAt > at ? session.restEndsAt : null,
		sets: replaceSet(returnActiveToPlanned(session.sets), { ...found.progress, state: 'active' })
	});
}

const isSamePerformance = (a: SetPerformance, b: SetPerformance) =>
	a.reps === b.reps && a.weight === b.weight && a.weightUnit === b.weightUnit;

/**
 * A set needs no activation first: doing it is what counts. Recording the same result again changes
 * nothing, so a lost response can safely be retried.
 */
export function recordSetResult(
	session: TrainingSession,
	setTargetId: number,
	performance: SetPerformance,
	at: Date
): SessionDecision<'completed'> {
	const found = findSet(session, setTargetId);
	if (!found.ok) return found;
	const { progress } = found;
	if (progress.result && isSamePerformance(progress.result, performance)) {
		return accepted('completed', session);
	}
	if (progress.state === 'completed') return rejected('already_recorded');
	if (progress.state === 'skipped') return rejected('invalid_transition');
	return accepted('completed', {
		...session,
		restEndsAt: progress.restSeconds ? new Date(at.getTime() + progress.restSeconds * 1000) : null,
		sets: replaceSet(session.sets, {
			...progress,
			state: 'completed',
			result: { ...performance, completedAt: at }
		})
	});
}

export function skipSetTarget(
	session: TrainingSession,
	setTargetId: number
): SessionDecision<'skipped'> {
	const found = findSet(session, setTargetId);
	if (!found.ok) return found;
	const { state } = found.progress;
	if (state === 'completed') return rejected('already_recorded');
	if (state === 'skipped') return accepted('skipped', session);
	return accepted('skipped', {
		...session,
		sets: replaceSet(session.sets, { ...found.progress, state: 'skipped' })
	});
}

/**
 * The Set Target whose Set Result can still be undone: the last one recorded in the running Training
 * Segment. Anything older is history.
 */
function undoableSetTargetId(session: Pick<TrainingSession, 'segments' | 'sets'>) {
	const since = activeSince(session);
	if (!since) return null;
	let last: { setTargetId: number; completedAt: Date } | null = null;
	for (const { setTargetId, result } of session.sets) {
		if (!result || result.completedAt < since) continue;
		if (!last || result.completedAt >= last.completedAt) {
			last = { setTargetId, completedAt: result.completedAt };
		}
	}
	return last?.setTargetId ?? null;
}

/**
 * Takes the last Set Result back and returns to its set, without a rest. Undoing a set that is
 * already open again changes nothing, so a lost response can safely be retried.
 */
export function undoSetResult(
	session: TrainingSession,
	setTargetId: number
): SessionDecision<'undone'> {
	const found = findSet(session, setTargetId);
	if (!found.ok) return found;
	if (found.progress.state === 'active') return accepted('undone', session);
	if (undoableSetTargetId(session) !== setTargetId) return rejected('invalid_transition');
	return accepted('undone', {
		...session,
		restEndsAt: null,
		sets: replaceSet(returnActiveToPlanned(session.sets), {
			...found.progress,
			state: 'active',
			result: null
		})
	});
}

export function dismissRest(session: TrainingSession): SessionDecision<'rest_dismissed'> {
	if (session.lifecycle !== 'active') return rejected('invalid_transition');
	return accepted('rest_dismissed', { ...session, restEndsAt: null });
}

export interface SessionCapabilities {
	canStart: boolean;
	canResume: boolean;
	canFinish: boolean;
	canReopen: boolean;
}

export function sessionCapabilities(lifecycle: SessionLifecycle): SessionCapabilities {
	return {
		canStart: lifecycle === 'planned',
		canResume: lifecycle === 'active',
		canFinish: lifecycle === 'active',
		canReopen: lifecycle === 'finished'
	};
}

export interface SetProgressCapabilities {
	canActivate: boolean;
	canComplete: boolean;
	canSkip: boolean;
	canUndo: boolean;
}

export function setProgressCapabilities(
	session: Pick<TrainingSession, 'lifecycle' | 'segments' | 'sets'>,
	{ setTargetId, state }: Pick<SetProgress, 'setTargetId' | 'state'>
): SetProgressCapabilities {
	const active = session.lifecycle === 'active';
	return {
		canActivate: active && (state === 'planned' || state === 'skipped'),
		canComplete: active && (state === 'planned' || state === 'active'),
		canSkip: active && (state === 'planned' || state === 'active'),
		canUndo: active && undoableSetTargetId(session) === setTargetId
	};
}
