import type { SetPerformance } from './set-performance';
import { workingSets } from './target-suggestion';

/** Entities added by a command have no id until they are stored. */
export interface SetTarget extends SetPerformance {
	readonly id: number | null;
	readonly restSeconds: number | null;
}

export interface PrescriptionExercise {
	readonly id: number | null;
	readonly exerciseId: number;
	readonly notes: string | null;
	/** In order: the first Set Target is set number 1. */
	readonly targets: readonly SetTarget[];
}

export interface PrescriptionDetails {
	readonly name: string | null;
	/** The Workout Date, as YYYY-MM-DD. */
	readonly date: string;
	readonly notes: string | null;
}

export interface WorkoutPrescription extends PrescriptionDetails {
	readonly exercises: readonly PrescriptionExercise[];
}

/** What the Training Session has made historical. The prescription may not contradict it. */
export interface TrainingFacts {
	readonly everFinished: boolean;
	readonly performedTargetIds: ReadonlySet<number>;
}

export type PrescriptionRejection = 'not_found' | 'invalid_transition';

export type PrescriptionDecision<T = object> =
	| ({ ok: true; prescription: WorkoutPrescription } & T)
	| { ok: false; code: PrescriptionRejection }
	/** The exercises or Set Targets are not the ones the command was meant for. */
	| { ok: false; code: 'conflict'; reason: 'exercises' | 'set_targets' };

const rejected = (code: PrescriptionRejection) => ({ ok: false, code }) as const;

/** Editing stays open during the first session, so an Athlete can adjust what is left to do. */
export function canEditPrescription(facts: TrainingFacts) {
	return !facts.everFinished;
}

export function canEditSetTarget(facts: TrainingFacts, setTargetId: number) {
	return canEditPrescription(facts) && !facts.performedTargetIds.has(setTargetId);
}

export function canRemoveExercise(facts: TrainingFacts, targetIds: readonly (number | null)[]) {
	return (
		canEditPrescription(facts) &&
		!targetIds.some((id) => id !== null && facts.performedTargetIds.has(id))
	);
}

export function canDeletePrescription(facts: TrainingFacts) {
	return canEditPrescription(facts) && facts.performedTargetIds.size === 0;
}

function clamp(value: number, maximum: number) {
	return Math.max(1, Math.min(value, maximum));
}

/** Inserts at a 1-based position. Positions past either end mean first or last. */
function insertAt<T>(
	items: readonly T[],
	inserted: readonly T[],
	position: number | null | undefined
) {
	const index = clamp(position ?? items.length + 1, items.length + 1) - 1;
	return { items: [...items.slice(0, index), ...inserted, ...items.slice(index)], index };
}

/**
 * Where an earlier attempt already inserted `count` items, for a list that no longer has the length
 * the Athlete saw. Null when anything else changed: only exactly that many more items, equal to the
 * requested ones and in their place, mean that the response was lost and this is a retry.
 */
function findInserted<T>(
	items: readonly T[],
	position: number | null | undefined,
	knownCount: number,
	isRequested: (item: T) => boolean,
	count = 1
) {
	if (items.length !== knownCount + count) return null;
	const index = clamp(position ?? knownCount + 1, knownCount + 1) - 1;
	return items.slice(index, index + count).every(isRequested) ? index : null;
}

function moveTo<T>(items: readonly T[], from: number, position: number) {
	const others = items.filter((_, index) => index !== from);
	return insertAt(others, [items[from]], clamp(position, items.length)).items;
}

function replaceExercise(
	prescription: WorkoutPrescription,
	index: number,
	targets: readonly SetTarget[]
): WorkoutPrescription {
	return {
		...prescription,
		exercises: prescription.exercises.map((entry, position) =>
			position === index ? { ...entry, targets } : entry
		)
	};
}

export function updateDetails(
	prescription: WorkoutPrescription,
	facts: TrainingFacts,
	details: PrescriptionDetails
): PrescriptionDecision {
	if (!canEditPrescription(facts)) return rejected('invalid_transition');
	return { ok: true, prescription: { ...prescription, ...details } };
}

/** `knownExerciseCount` is how many exercises the Athlete saw. It lets a retry change nothing. */
export function addExercise(
	prescription: WorkoutPrescription,
	facts: TrainingFacts,
	entry: { exerciseId: number; notes: string | null },
	position?: number | null,
	knownExerciseCount?: number
): PrescriptionDecision<{ exerciseIndex: number }> {
	if (!canEditPrescription(facts)) return rejected('invalid_transition');
	const { exercises } = prescription;
	if (knownExerciseCount !== undefined && exercises.length !== knownExerciseCount) {
		const exerciseIndex = findInserted(
			exercises,
			position,
			knownExerciseCount,
			({ exerciseId, notes }) => exerciseId === entry.exerciseId && notes === entry.notes
		);
		return exerciseIndex === null
			? { ok: false, code: 'conflict', reason: 'exercises' }
			: { ok: true, prescription, exerciseIndex };
	}
	const { items, index } = insertAt<PrescriptionExercise>(
		exercises,
		[{ ...entry, id: null, targets: [] }],
		position
	);
	return { ok: true, prescription: { ...prescription, exercises: items }, exerciseIndex: index };
}

export function moveExercise(
	prescription: WorkoutPrescription,
	facts: TrainingFacts,
	prescriptionExerciseId: number,
	position: number
): PrescriptionDecision {
	if (!canEditPrescription(facts)) return rejected('invalid_transition');
	const from = prescription.exercises.findIndex(({ id }) => id === prescriptionExerciseId);
	if (from < 0) return rejected('not_found');
	return {
		ok: true,
		prescription: {
			...prescription,
			exercises: moveTo(prescription.exercises, from, position)
		}
	};
}

export function removeExercise(
	prescription: WorkoutPrescription,
	facts: TrainingFacts,
	prescriptionExerciseId: number
): PrescriptionDecision {
	if (!canEditPrescription(facts)) return rejected('invalid_transition');
	const entry = prescription.exercises.find(({ id }) => id === prescriptionExerciseId);
	if (!entry) return rejected('not_found');
	const targetIds = entry.targets.map(({ id }) => id);
	if (!canRemoveExercise(facts, targetIds)) return rejected('invalid_transition');
	return {
		ok: true,
		prescription: {
			...prescription,
			exercises: prescription.exercises.filter((candidate) => candidate !== entry)
		}
	};
}

type SetTargetValues = Omit<SetTarget, 'id'>;

export const isSameTarget = (one: SetTargetValues, other: SetTargetValues) =>
	one.reps === other.reps &&
	one.weight === other.weight &&
	one.weightUnit === other.weightUnit &&
	one.restSeconds === other.restSeconds;

/**
 * Adds `setCount` equal Set Targets, and answers with the first. `knownSetCount` is how many the
 * Athlete saw. It lets a retry change nothing.
 */
export function addSetTargets(
	prescription: WorkoutPrescription,
	facts: TrainingFacts,
	prescriptionExerciseId: number,
	target: SetTargetValues,
	setNumber?: number | null,
	knownSetCount?: number,
	setCount = 1
): PrescriptionDecision<{ exerciseIndex: number; targetIndex: number }> {
	if (!canEditPrescription(facts)) return rejected('invalid_transition');
	const exerciseIndex = prescription.exercises.findIndex(({ id }) => id === prescriptionExerciseId);
	if (exerciseIndex < 0) return rejected('not_found');
	const { targets } = prescription.exercises[exerciseIndex];
	if (knownSetCount !== undefined && targets.length !== knownSetCount) {
		const targetIndex = findInserted(
			targets,
			setNumber,
			knownSetCount,
			(existing) => isSameTarget(existing, target),
			setCount
		);
		return targetIndex === null
			? { ok: false, code: 'conflict', reason: 'set_targets' }
			: { ok: true, prescription, exerciseIndex, targetIndex };
	}
	const added = Array.from({ length: setCount }, () => ({ ...target, id: null }));
	const { items, index } = insertAt<SetTarget>(targets, added, setNumber);
	return {
		ok: true,
		prescription: replaceExercise(prescription, exerciseIndex, items),
		exerciseIndex,
		targetIndex: index
	};
}

function locateTarget(prescription: WorkoutPrescription, setTargetId: number) {
	for (const [exerciseIndex, { targets }] of prescription.exercises.entries()) {
		const targetIndex = targets.findIndex(({ id }) => id === setTargetId);
		if (targetIndex >= 0) return { exerciseIndex, targetIndex, targets };
	}
	return null;
}

export function updateSetTarget(
	prescription: WorkoutPrescription,
	facts: TrainingFacts,
	prescriptionExerciseId: number,
	setTargetId: number,
	target: SetTargetValues,
	setNumber: number
): PrescriptionDecision {
	if (!canEditPrescription(facts)) return rejected('invalid_transition');
	const located = locateTarget(prescription, setTargetId);
	if (!located || prescription.exercises[located.exerciseIndex].id !== prescriptionExerciseId) {
		return rejected('not_found');
	}
	if (!canEditSetTarget(facts, setTargetId)) return rejected('invalid_transition');
	const updated = located.targets.map((entry) =>
		entry.id === setTargetId ? { ...target, id: setTargetId } : entry
	);
	return {
		ok: true,
		prescription: replaceExercise(
			prescription,
			located.exerciseIndex,
			moveTo(updated, located.targetIndex, setNumber)
		)
	};
}

export function deleteSetTarget(
	prescription: WorkoutPrescription,
	facts: TrainingFacts,
	setTargetId: number
): PrescriptionDecision {
	if (!canEditPrescription(facts)) return rejected('invalid_transition');
	const located = locateTarget(prescription, setTargetId);
	if (!located) return rejected('not_found');
	if (!canEditSetTarget(facts, setTargetId)) return rejected('invalid_transition');
	return {
		ok: true,
		prescription: replaceExercise(
			prescription,
			located.exerciseIndex,
			located.targets.filter(({ id }) => id !== setTargetId)
		)
	};
}

/**
 * Gives the working sets of an exercise a new target and leaves its warm-ups alone. An exercise
 * without any Set Target gets `setCount` new ones.
 */
export function setWorkingTarget(
	prescription: WorkoutPrescription,
	facts: TrainingFacts,
	prescriptionExerciseId: number,
	{ reps, weight, weightUnit }: SetPerformance,
	setCount: number
): PrescriptionDecision {
	if (!canEditPrescription(facts)) return rejected('invalid_transition');
	const index = prescription.exercises.findIndex(({ id }) => id === prescriptionExerciseId);
	if (index < 0) return rejected('not_found');

	const { targets } = prescription.exercises[index];
	const target = { reps, weight, weightUnit };
	if (targets.length === 0) {
		const added = Array.from({ length: setCount }, () => ({
			...target,
			id: null,
			restSeconds: null
		}));
		return { ok: true, prescription: replaceExercise(prescription, index, added) };
	}

	const working = new Set(workingSets(targets, (entry) => entry));
	for (const { id } of working) {
		if (id !== null && !canEditSetTarget(facts, id)) return rejected('invalid_transition');
	}
	return {
		ok: true,
		prescription: replaceExercise(
			prescription,
			index,
			targets.map((entry) => (working.has(entry) ? { ...entry, ...target } : entry))
		)
	};
}

/** Copies what was prescribed, never what was performed. */
export function repeatPrescription(source: WorkoutPrescription, date: string): WorkoutPrescription {
	return {
		name: source.name,
		notes: source.notes,
		date,
		exercises: source.exercises.map((entry) => ({
			...entry,
			id: null,
			targets: entry.targets.map((target) => ({ ...target, id: null }))
		}))
	};
}
