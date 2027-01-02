import { describe, expect, it } from 'vitest';
import { setPerformance } from './set-performance';
import {
	addExercise,
	addSetTargets,
	canDeletePrescription,
	deleteSetTarget,
	moveExercise,
	removeExercise,
	repeatPrescription,
	setWorkingTarget,
	updateDetails,
	updateSetTarget,
	type PrescriptionDecision,
	type TrainingFacts,
	type WorkoutPrescription
} from './workout-prescription';

const target = (id: number | null, reps = 8) => ({
	id,
	...setPerformance(reps, 100, 'kg'),
	restSeconds: 90
});
const prescription: WorkoutPrescription = {
	name: 'Leg day',
	date: '2026-07-13',
	notes: 'Slow',
	exercises: [
		{ id: 10, exerciseId: 1, notes: null, targets: [target(100), target(101), target(102)] },
		{ id: 11, exerciseId: 2, notes: 'Belt', targets: [target(110)] },
		{ id: 12, exerciseId: 1, notes: null, targets: [] }
	]
};
const untouched: TrainingFacts = { everFinished: false, performedTargetIds: new Set() };
const performedFirst: TrainingFacts = { everFinished: false, performedTargetIds: new Set([100]) };
const historical: TrainingFacts = { everFinished: true, performedTargetIds: new Set() };
const invalid = { ok: false, code: 'invalid_transition' };
const notFound = { ok: false, code: 'not_found' };

function accept(decision: PrescriptionDecision) {
	if (!decision.ok) throw new Error(`Rejected: ${decision.code}`);
	return decision.prescription;
}
const exerciseIds = (value: WorkoutPrescription) => value.exercises.map(({ id }) => id);
const targetIds = (value: WorkoutPrescription, index = 0) =>
	value.exercises[index].targets.map(({ id }) => id);

describe('ordering', () => {
	it.each([
		[1, [null, 10, 11, 12]],
		[3, [10, 11, null, 12]],
		[undefined, [10, 11, 12, null]],
		[99, [10, 11, 12, null]],
		[-5, [null, 10, 11, 12]]
	])('adds a Prescription Exercise at position %s', (position, expected) => {
		const added = addExercise(prescription, untouched, { exerciseId: 3, notes: null }, position);
		expect(exerciseIds(accept(added))).toEqual(expected);
	});

	it.each([
		[10, 3, [11, 12, 10]],
		[12, 1, [12, 10, 11]],
		[11, 2, [10, 11, 12]],
		[10, 99, [11, 12, 10]]
	])('moves Prescription Exercise %s to position %s', (id, position, expected) => {
		expect(exerciseIds(accept(moveExercise(prescription, untouched, id, position)))).toEqual(
			expected
		);
	});

	it('renumbers Set Targets around an added, moved, or deleted one', () => {
		expect(targetIds(accept(addSetTargets(prescription, untouched, 10, target(null), 2)))).toEqual([
			100,
			null,
			101,
			102
		]);
		expect(
			targetIds(accept(updateSetTarget(prescription, untouched, 10, 102, target(null), 1)))
		).toEqual([102, 100, 101]);
		expect(targetIds(accept(deleteSetTarget(prescription, untouched, 101)))).toEqual([100, 102]);
	});
});

describe('adding a Set Target again after a lost response', () => {
	const add = (
		value: WorkoutPrescription,
		reps: number,
		setNumber: number,
		knownSetCount: number
	) => addSetTargets(value, untouched, 10, target(null, reps), setNumber, knownSetCount);
	const conflict = { ok: false, code: 'conflict', reason: 'set_targets' };

	it.each([1, 2, 4])('changes nothing when it is already there as set %i', (setNumber) => {
		const added = accept(add(prescription, 5, setNumber, 3));
		expect(targetIds(added)).toHaveLength(4);
		expect(add(added, 5, setNumber, 3)).toEqual({
			ok: true,
			prescription: added,
			exerciseIndex: 0,
			targetIndex: setNumber - 1
		});
		expect(targetIds(accept(add(added, 5, setNumber, 4)))).toHaveLength(5);
	});

	it('refuses to guess when the sets are not the ones the Athlete saw', () => {
		const added = accept(add(prescription, 5, 4, 3));
		expect(add(added, 6, 4, 3)).toEqual(conflict);
		expect(add(added, 5, 4, 2)).toEqual(conflict);
		expect(add(prescription, 5, 5, 4)).toEqual(conflict);
	});
});

describe('adding equal Set Targets at once', () => {
	const add = (value: WorkoutPrescription, knownSetCount: number, setCount: number, reps = 5) =>
		addSetTargets(value, untouched, 10, target(null, reps), null, knownSetCount, setCount);
	const conflict = { ok: false, code: 'conflict', reason: 'set_targets' };

	it('puts them after the others, and only once however often it is asked', () => {
		const added = accept(add(prescription, 3, 3));
		expect(added.exercises[0].targets.map(({ id, reps }) => [id, reps])).toEqual([
			[100, 8],
			[101, 8],
			[102, 8],
			[null, 5],
			[null, 5],
			[null, 5]
		]);
		expect(add(added, 3, 3)).toEqual({
			ok: true,
			prescription: added,
			exerciseIndex: 0,
			targetIndex: 3
		});
	});

	it('refuses to guess when other sets were added meanwhile', () => {
		const added = accept(add(prescription, 3, 3));
		expect(add(added, 3, 2)).toEqual(conflict);
		expect(add(added, 3, 3, 6)).toEqual(conflict);
		const mixed = accept(add(accept(add(prescription, 3, 1, 6)), 4, 1, 5));
		expect(add(mixed, 3, 2, 5)).toEqual(conflict);
	});
});

describe('adding an exercise again after a lost response', () => {
	const add = (value: WorkoutPrescription, knownExerciseCount: number, change = {}) =>
		addExercise(
			value,
			untouched,
			{ exerciseId: 1, notes: null, ...change },
			null,
			knownExerciseCount
		);
	const conflict = { ok: false, code: 'conflict', reason: 'exercises' };
	const added = accept(add(prescription, 3));

	it('changes nothing, while the same exercise can still be added on purpose', () => {
		expect(exerciseIds(added)).toEqual([10, 11, 12, null]);
		expect(add(added, 3)).toEqual({ ok: true, prescription: added, exerciseIndex: 3 });
		expect(accept(add(added, 4)).exercises).toHaveLength(5);
	});

	it('refuses to guess when the exercises are not the ones the Athlete saw', () => {
		expect(add(added, 3, { exerciseId: 2 })).toEqual(conflict);
		expect(add(added, 3, { notes: 'Slow' })).toEqual(conflict);
		expect(add(added, 2)).toEqual(conflict);
		expect(add(prescription, 4)).toEqual(conflict);
	});
});

describe('history', () => {
	it('keeps a performed Set Target while the rest stays editable', () => {
		expect(updateSetTarget(prescription, performedFirst, 10, 100, target(null), 1)).toEqual(
			invalid
		);
		expect(deleteSetTarget(prescription, performedFirst, 100)).toEqual(invalid);
		expect(removeExercise(prescription, performedFirst, 10)).toEqual(invalid);
		expect(canDeletePrescription(performedFirst)).toBe(false);

		expect(deleteSetTarget(prescription, performedFirst, 101).ok).toBe(true);
		expect(removeExercise(prescription, performedFirst, 11).ok).toBe(true);
	});

	it.each([
		['details', updateDetails(prescription, historical, prescription)],
		['added exercise', addExercise(prescription, historical, { exerciseId: 3, notes: null })],
		['moved exercise', moveExercise(prescription, historical, 10, 2)],
		['removed exercise', removeExercise(prescription, historical, 12)],
		['added target', addSetTargets(prescription, historical, 10, target(null))],
		['updated target', updateSetTarget(prescription, historical, 10, 100, target(null), 1)],
		['deleted target', deleteSetTarget(prescription, historical, 100)]
	])('rejects a change once the session was ever finished: %s', (_, decision) => {
		expect(decision).toEqual(invalid);
	});
});

it('does not find parts of another prescription', () => {
	expect(moveExercise(prescription, untouched, 99, 1)).toEqual(notFound);
	expect(removeExercise(prescription, untouched, 99)).toEqual(notFound);
	expect(addSetTargets(prescription, untouched, 99, target(null))).toEqual(notFound);
	expect(deleteSetTarget(prescription, untouched, 99)).toEqual(notFound);
	// The Set Target exists, but under another Prescription Exercise.
	expect(updateSetTarget(prescription, untouched, 11, 100, target(null), 1)).toEqual(notFound);
});

it('repeats what was prescribed with new identities', () => {
	const repeated = repeatPrescription(prescription, '2026-07-20');
	expect(repeated).toMatchObject({ name: 'Leg day', date: '2026-07-20', notes: 'Slow' });
	expect(exerciseIds(repeated)).toEqual([null, null, null]);
	expect(repeated.exercises[0].targets).toEqual([target(null), target(null), target(null)]);
	expect(repeated.exercises[1].notes).toBe('Belt');
});

describe('a new target for the working sets', () => {
	const heavier = setPerformance(8, 102.5, 'kg');

	it('leaves warm-ups, rest, and identities alone', () => {
		const warmUp = { id: 99, ...setPerformance(8, 60, 'kg'), restSeconds: 30 };
		const [first, ...others] = prescription.exercises;
		const withWarmUp = {
			...prescription,
			exercises: [{ ...first, targets: [warmUp, ...first.targets] }, ...others]
		};
		const changed = accept(setWorkingTarget(withWarmUp, untouched, 10, heavier, 5));
		expect(changed.exercises[0].targets).toEqual([
			warmUp,
			...first.targets.map((entry) => ({ ...entry, weight: 102.5 }))
		]);
		expect(changed.exercises.slice(1)).toEqual(others);
	});

	it('adds sets to an exercise that has none', () => {
		const changed = accept(setWorkingTarget(prescription, untouched, 12, heavier, 3));
		expect(changed.exercises[2].targets).toEqual(
			Array.from({ length: 3 }, () => ({ ...heavier, id: null, restSeconds: null }))
		);
	});

	it.each([
		['a performed set', performedFirst, 10, invalid],
		['a historical prescription', historical, 10, invalid],
		['an unknown exercise', untouched, 999, notFound]
	])('is rejected for %s', (_, facts, id, rejection) => {
		expect(setWorkingTarget(prescription, facts, id, heavier, 3)).toEqual(rejection);
	});
});
