import { describe, expect, it } from 'vitest';
import { setPerformance } from './set-performance';
import {
	activateSetTarget,
	activeSince,
	dismissRest,
	finish,
	plannedSession,
	recordSetResult,
	reopen,
	skipSetTarget,
	setProgressCapabilities,
	start,
	undoSetResult,
	type SessionDecision,
	type SetProgressState,
	type TrainingSession
} from './training-session';

const at = (time: string) => new Date(`2026-07-13T${time}Z`);
const START = at('10:00:00');
const performed = setPerformance(8, 100, 'kg');
const invalid = { ok: false, code: 'invalid_transition' };

const planned = plannedSession([
	{ setTargetId: 1, restSeconds: 90 },
	{ setTargetId: 2, restSeconds: null }
]);

function accept<T extends string>(decision: SessionDecision<T>) {
	if (!decision.ok) throw new Error(`Rejected: ${decision.code}`);
	return decision.session;
}

const active = accept(start(planned, START));
const stateOf = (session: TrainingSession, setTargetId = 1) =>
	session.sets.find((entry) => entry.setTargetId === setTargetId)?.state;

/** A session whose first Set Target is in `state`. */
function withFirstSet(state: SetProgressState) {
	if (state === 'planned') return active;
	if (state === 'skipped') return accept(skipSetTarget(active, 1));
	const activated = accept(activateSetTarget(active, 1, START));
	return state === 'active' ? activated : accept(recordSetResult(activated, 1, performed, START));
}

describe('Training Session lifecycle', () => {
	it('starts once and opens the first Training Segment', () => {
		expect(active).toMatchObject({ lifecycle: 'active', startedAt: START, finishedAt: null });
		expect(activeSince(active)).toEqual(START);
		expect(start(active, at('10:05:00'))).toEqual({
			ok: true,
			transition: 'resumed',
			session: active
		});
	});

	it('counts only active time across reopened Training Segments', () => {
		const finished = accept(finish(active, at('10:30:00')));
		expect(finished).toMatchObject({
			lifecycle: 'finished',
			finishedAt: at('10:30:00'),
			durationSeconds: 1800
		});
		const reopened = accept(reopen(finished, at('18:00:00')));
		expect(activeSince(reopened)).toEqual(at('18:00:00'));

		const refinished = accept(finish(reopened, at('18:01:30')));
		expect(refinished.durationSeconds).toBe(1890);
		expect(refinished.finishedAt).toEqual(at('10:30:00'));
		expect(refinished.segments[0]).toEqual(finished.segments[0]);
	});

	it('never records negative time when the clock moves backwards', () => {
		const finished = accept(finish(active, at('09:59:00')));
		expect(finished.durationSeconds).toBe(0);
		expect(finished.finishedAt).toEqual(START);
	});

	it('returns an unfinished active Set Target to planned and clears the rest', () => {
		const resting = accept(activateSetTarget(withFirstSet('completed'), 2, START));
		expect(resting.restEndsAt).not.toBeNull();
		const finished = accept(finish(resting, at('10:10:00')));
		expect(finished.restEndsAt).toBeNull();
		expect(stateOf(finished, 1)).toBe('completed');
		expect(stateOf(finished, 2)).toBe('planned');
	});

	const finished = accept(finish(active, at('10:30:00')));
	it.each([
		['finish a planned session', finish(planned, START)],
		['reopen a planned session', reopen(planned, START)],
		['reopen an active session', reopen(active, START)],
		['start a finished session', start(finished, START)],
		['finish a finished session', finish(finished, START)],
		['activate a Set Target before starting', activateSetTarget(planned, 1, START)],
		['skip a Set Target after finishing', skipSetTarget(finished, 1)],
		['record a Set Result after finishing', recordSetResult(finished, 1, performed, START)],
		['undo a Set Result after finishing', undoSetResult(finished, 1)],
		['dismiss a rest after finishing', dismissRest(finished)]
	])('does not %s', (_, decision) => {
		expect(decision).toEqual(invalid);
	});
});

describe('Set Progress', () => {
	it.each<[SetProgressState, boolean, boolean, boolean]>([
		// state, activate, record, skip
		['planned', true, true, true],
		['active', true, true, true],
		['completed', false, false, false],
		['skipped', true, false, true]
	])('from %s: activate %s, record %s, skip %s', (state, canActivate, canRecord, canSkip) => {
		const session = withFirstSet(state);
		expect(activateSetTarget(session, 1, START).ok).toBe(canActivate);
		expect(recordSetResult(session, 1, { ...performed, reps: performed.reps + 1 }, START).ok).toBe(
			canRecord
		);
		expect(skipSetTarget(session, 1).ok).toBe(canSkip);
	});

	it('says that a Set Result is already there instead of replacing it', () => {
		const completed = withFirstSet('completed');
		const recorded = { ok: false, code: 'already_recorded' };
		const other = { ...performed, reps: performed.reps + 1 };
		expect(recordSetResult(completed, 1, other, START)).toEqual(recorded);
		expect(activateSetTarget(completed, 1, START)).toEqual(recorded);
		expect(skipSetTarget(completed, 1)).toEqual(recorded);
	});

	it('keeps at most one Set Target active', () => {
		const second = accept(activateSetTarget(withFirstSet('active'), 2, START));
		expect(stateOf(second, 1)).toBe('planned');
		expect(stateOf(second, 2)).toBe('active');
	});

	it('records a planned Set Target exactly like an active one', () => {
		const recorded = accept(recordSetResult(active, 1, performed, START));
		expect(recorded).toEqual(withFirstSet('completed'));
	});

	it('leaves the active Set Target alone when another one is recorded', () => {
		const second = accept(activateSetTarget(active, 2, START));
		const recorded = accept(recordSetResult(second, 1, performed, START));
		expect([stateOf(recorded, 1), stateOf(recorded, 2)]).toEqual(['completed', 'active']);
	});

	it('starts the rest prescribed by the completed Set Target', () => {
		expect(withFirstSet('completed').restEndsAt).toEqual(at('10:01:30'));
		const noRest = accept(activateSetTarget(withFirstSet('completed'), 2, START));
		expect(accept(recordSetResult(noRest, 2, performed, START)).restEndsAt).toBeNull();
	});

	it('puts a rest away when the next set starts after it, but not before', () => {
		const resting = withFirstSet('completed');
		const activateAt = (time: string) => accept(activateSetTarget(resting, 2, at(time)));
		expect(activateAt('10:01:29').restEndsAt).toEqual(at('10:01:30'));
		expect(activateAt('10:01:30').restEndsAt).toBeNull();
	});

	it('changes nothing when a submission is repeated', () => {
		const completed = withFirstSet('completed');
		expect(recordSetResult(completed, 1, { ...performed }, at('10:20:00'))).toEqual({
			ok: true,
			transition: 'completed',
			session: completed
		});
		const skipped = withFirstSet('skipped');
		expect(accept(skipSetTarget(skipped, 1))).toBe(skipped);
	});

	it('does not find a Set Target from another prescription', () => {
		expect(activateSetTarget(active, 99, START)).toEqual({ ok: false, code: 'not_found' });
	});

	it('leaves the given session unchanged', () => {
		const before = structuredClone(active);
		withFirstSet('completed');
		expect(active).toEqual(before);
	});
});

describe('undoing a Set Result', () => {
	const first = withFirstSet('completed');
	const both = accept(recordSetResult(first, 2, performed, at('10:05:00')));
	const undoable = (session: TrainingSession) =>
		session.sets
			.filter((entry) => setProgressCapabilities(session, entry).canUndo)
			.map(({ setTargetId }) => setTargetId);

	it('opens the last recorded set again without its result or rest', () => {
		const undone = accept(undoSetResult(first, 1));
		expect(undone.sets[0]).toMatchObject({ state: 'active', result: null });
		expect(undone.restEndsAt).toBeNull();
		expect(accept(recordSetResult(undone, 1, { ...performed, reps: 9 }, START)).sets[0]).toEqual({
			...first.sets[0],
			result: { ...performed, reps: 9, completedAt: START }
		});
	});

	it('takes results back from the last to the first', () => {
		expect(undoable(both)).toEqual([2]);
		expect(undoSetResult(both, 1)).toEqual(invalid);
		const undone = accept(undoSetResult(both, 2));
		expect(undoable(undone)).toEqual([1]);
		const undoneTwice = accept(undoSetResult(undone, 1));
		expect([stateOf(undoneTwice, 1), stateOf(undoneTwice, 2)]).toEqual(['active', 'planned']);
	});

	it('goes by when a set was recorded, not by where it stands', () => {
		const secondFirst = accept(recordSetResult(active, 2, performed, START));
		const session = accept(recordSetResult(secondFirst, 1, performed, at('10:05:00')));
		expect(undoable(session)).toEqual([1]);
	});

	it('changes nothing when it is repeated, or when there is no result', () => {
		const undone = accept(undoSetResult(first, 1));
		expect(accept(undoSetResult(undone, 1))).toBe(undone);
		expect(undoSetResult(active, 1)).toEqual(invalid);
		expect(undoSetResult(withFirstSet('skipped'), 1)).toEqual(invalid);
	});

	it('never reaches back into a Training Segment that was finished', () => {
		const finished = accept(finish(first, at('10:30:00')));
		const reopened = accept(reopen(finished, at('18:00:00')));
		expect([undoable(finished), undoable(reopened)]).toEqual([[], []]);
		expect(undoSetResult(reopened, 1)).toEqual(invalid);

		const recorded = accept(recordSetResult(reopened, 2, performed, at('18:05:00')));
		expect(undoable(recorded)).toEqual([2]);
		expect(undoable(accept(undoSetResult(recorded, 2)))).toEqual([]);
	});
});
