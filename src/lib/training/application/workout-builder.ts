import type { AthleteId } from '../domain/athlete-id';
import { customExercise, isVisibleTo } from '../domain/exercise-catalog';
import { setPerformance, type WeightUnit } from '../domain/set-performance';
import {
	addExercise,
	addSetTargets,
	canDeletePrescription,
	canEditPrescription,
	deleteSetTarget,
	moveExercise,
	removeExercise,
	repeatPrescription,
	setWorkingTarget,
	updateDetails,
	updateSetTarget,
	type PrescriptionDecision
} from '../domain/workout-prescription';
import type { PrescriptionLocator, TrainingStores, TrainingUnitOfWork } from './ports';

export interface SetTargetValues {
	reps: number;
	weight?: number | null;
	weightUnit?: WeightUnit | null;
	restSeconds?: number | null;
}

interface PrescriptionValues {
	name?: string;
	date: string;
	notes?: string;
}

/** Everything a Workout Builder can be asked to do, by command name. */
interface Commands {
	create_prescription: {
		/** The same for every attempt to create one Workout Prescription. */
		creationToken?: string;
	} & PrescriptionValues;
	update_prescription: { prescriptionId: number } & PrescriptionValues;
	delete_prescription: { prescriptionId: number };
	repeat_prescription: { prescriptionId: number; repeatToken: string; date: string };
	add_prescription_exercise: {
		prescriptionId: number;
		exerciseId: number;
		/** How many exercises the Athlete saw, which makes a retry safe. */
		knownExerciseCount?: number;
		order?: number | null;
		notes?: string | null;
	};
	create_custom_exercise: {
		prescriptionId: number;
		name: string;
		muscleGroup?: string | null;
		description?: string | null;
		order?: number | null;
	};
	move_prescription_exercise: { prescriptionExerciseId: number; order: number };
	remove_prescription_exercise: { prescriptionExerciseId: number };
	add_set_target: {
		prescriptionExerciseId: number;
		/** How many Set Targets the Athlete saw, which makes a retry safe. */
		knownSetCount?: number;
		/** Where they go. They follow the other Set Targets without it. */
		setNumber?: number;
		/** How many equal Set Targets to add. */
		setCount?: number;
	} & SetTargetValues;
	update_set_target: {
		prescriptionExerciseId: number;
		setTargetId: number;
		setNumber: number;
	} & SetTargetValues;
	delete_set_target: { setTargetId: number };
	set_working_target: {
		prescriptionExerciseId: number;
		/** How many sets to add when the exercise has none. */
		setCount: number;
	} & Pick<SetTargetValues, 'reps' | 'weight' | 'weightUnit'>;
}

/** The identities a successful command creates. Commands not listed create none. */
interface CreatedIds {
	create_prescription: { prescriptionId: number };
	repeat_prescription: { prescriptionId: number };
	add_prescription_exercise: { prescriptionExerciseId: number };
	create_custom_exercise: { exerciseId: number; prescriptionExerciseId: number };
	/** The first one that was added. */
	add_set_target: { setTargetId: number };
}

type CommandType = keyof Commands;

export type WorkoutBuilderCommand<T extends CommandType = CommandType> = {
	[K in T]: { type: K } & Commands[K];
}[T];

export type WorkoutBuilderRejection =
	| { ok: false; code: 'not_found' | 'invalid_transition' }
	| {
			ok: false;
			code: 'conflict';
			reason:
				| 'custom_exercise_name'
				| 'creation_token'
				| 'repeat_token'
				| 'exercises'
				| 'set_targets';
	  };

export type WorkoutBuilderOutcome<T extends CommandType = CommandType> =
	| {
			[K in T]: { ok: true; command: K } & (K extends keyof CreatedIds ? CreatedIds[K] : object);
	  }[T]
	| WorkoutBuilderRejection;

type Handlers = {
	[K in CommandType]: (
		stores: TrainingStores,
		athleteId: AthleteId,
		command: Commands[K]
	) => Promise<WorkoutBuilderOutcome<K>>;
};

const NOT_FOUND = { ok: false, code: 'not_found' } as const;
const INVALID_TRANSITION = { ok: false, code: 'invalid_transition' } as const;

function storedId(id: number | null) {
	if (id === null) throw new Error('A stored part of a Workout Prescription has no id.');
	return id;
}

const details = ({ name, date, notes }: PrescriptionValues) => ({
	name: name || null,
	date,
	notes: notes || null
});

const target = ({ reps, weight, weightUnit, restSeconds }: SetTargetValues) => ({
	...setPerformance(reps, weight, weightUnit),
	restSeconds: restSeconds ?? null
});

/** Loads the prescription, applies one domain decision, and stores what it decided. */
async function edit<T extends object>(
	{ prescriptions }: TrainingStores,
	athleteId: AthleteId,
	locator: PrescriptionLocator,
	decide: (
		prescription: Parameters<typeof updateDetails>[0],
		facts: Parameters<typeof updateDetails>[1]
	) => PrescriptionDecision<T>
) {
	const stored = await prescriptions.lock(athleteId, locator);
	if (!stored) return NOT_FOUND;
	const decision = decide(stored.prescription, stored.facts);
	if (!decision.ok) return decision;
	return { ...decision, saved: await prescriptions.save(stored, decision.prescription) };
}

const handlers: Handlers = {
	async create_prescription({ prescriptions }, athleteId, command) {
		const { creationToken } = command;
		const wanted = details(command);
		const created = await prescriptions.add(
			athleteId,
			{ ...wanted, exercises: [] },
			creationToken ? { token: creationToken, repeatedFromId: null } : undefined
		);
		if (created !== null) {
			return { ok: true, command: 'create_prescription', prescriptionId: created };
		}

		const existing = creationToken && (await prescriptions.findCreated(athleteId, creationToken));
		return existing &&
			existing.repeatedFromId === null &&
			existing.name === wanted.name &&
			existing.date === wanted.date &&
			existing.notes === wanted.notes
			? { ok: true, command: 'create_prescription', prescriptionId: existing.id }
			: { ok: false, code: 'conflict', reason: 'creation_token' };
	},

	async update_prescription(stores, athleteId, command) {
		const edited = await edit(stores, athleteId, command, (prescription, facts) =>
			updateDetails(prescription, facts, details(command))
		);
		return edited.ok ? { ok: true, command: 'update_prescription' } : edited;
	},

	async delete_prescription({ prescriptions }, athleteId, command) {
		const stored = await prescriptions.lock(athleteId, command);
		if (!stored) return NOT_FOUND;
		if (!canDeletePrescription(stored.facts)) return INVALID_TRANSITION;
		await prescriptions.remove(stored);
		return { ok: true, command: 'delete_prescription' };
	},

	async repeat_prescription({ prescriptions }, athleteId, command) {
		const { prescriptionId, repeatToken, date } = command;
		const source = await prescriptions.lock(athleteId, { prescriptionId });
		if (!source) return NOT_FOUND;
		const created = await prescriptions.add(
			athleteId,
			repeatPrescription(source.prescription, date),
			{ token: repeatToken, repeatedFromId: prescriptionId }
		);
		if (created !== null) {
			return { ok: true, command: 'repeat_prescription', prescriptionId: created };
		}

		const existing = await prescriptions.findCreated(athleteId, repeatToken);
		return existing?.repeatedFromId === prescriptionId && existing.date === date
			? { ok: true, command: 'repeat_prescription', prescriptionId: existing.id }
			: { ok: false, code: 'conflict', reason: 'repeat_token' };
	},

	async add_prescription_exercise(stores, athleteId, command) {
		const { prescriptionId, exerciseId, notes, order, knownExerciseCount } = command;
		const exercise = await stores.catalog.find(exerciseId);
		if (!exercise || !isVisibleTo(athleteId, exercise)) return NOT_FOUND;
		const edited = await edit(stores, athleteId, { prescriptionId }, (prescription, facts) =>
			addExercise(
				prescription,
				facts,
				{ exerciseId, notes: notes || null },
				order,
				knownExerciseCount
			)
		);
		if (!edited.ok) return edited;
		return {
			ok: true,
			command: 'add_prescription_exercise',
			prescriptionExerciseId: storedId(edited.saved.exercises[edited.exerciseIndex].id)
		};
	},

	async create_custom_exercise({ prescriptions, catalog }, athleteId, command) {
		const { prescriptionId, order } = command;
		const stored = await prescriptions.lock(athleteId, { prescriptionId });
		if (!stored) return NOT_FOUND;
		// Checked first, because a rejection must not leave a new Custom Exercise behind.
		if (!canEditPrescription(stored.facts)) return INVALID_TRANSITION;
		const exerciseId = await catalog.addCustom(athleteId, customExercise(command));
		if (exerciseId === null) {
			return { ok: false, code: 'conflict', reason: 'custom_exercise_name' };
		}

		const decision = addExercise(
			stored.prescription,
			stored.facts,
			{ exerciseId, notes: null },
			order
		);
		if (!decision.ok) return decision;
		const saved = await prescriptions.save(stored, decision.prescription);
		return {
			ok: true,
			command: 'create_custom_exercise',
			exerciseId,
			prescriptionExerciseId: storedId(saved.exercises[decision.exerciseIndex].id)
		};
	},

	async move_prescription_exercise(stores, athleteId, { prescriptionExerciseId, order }) {
		const edited = await edit(
			stores,
			athleteId,
			{ prescriptionExerciseId },
			(prescription, facts) => moveExercise(prescription, facts, prescriptionExerciseId, order)
		);
		return edited.ok ? { ok: true, command: 'move_prescription_exercise' } : edited;
	},

	async remove_prescription_exercise(stores, athleteId, { prescriptionExerciseId }) {
		const edited = await edit(
			stores,
			athleteId,
			{ prescriptionExerciseId },
			(prescription, facts) => removeExercise(prescription, facts, prescriptionExerciseId)
		);
		return edited.ok ? { ok: true, command: 'remove_prescription_exercise' } : edited;
	},

	async add_set_target(stores, athleteId, command) {
		const { prescriptionExerciseId, setNumber, knownSetCount, setCount } = command;
		const edited = await edit(
			stores,
			athleteId,
			{ prescriptionExerciseId },
			(prescription, facts) =>
				addSetTargets(
					prescription,
					facts,
					prescriptionExerciseId,
					target(command),
					setNumber,
					knownSetCount,
					setCount
				)
		);
		if (!edited.ok) return edited;
		const { targets } = edited.saved.exercises[edited.exerciseIndex];
		return {
			ok: true,
			command: 'add_set_target',
			setTargetId: storedId(targets[edited.targetIndex].id)
		};
	},

	async update_set_target(stores, athleteId, command) {
		const { prescriptionExerciseId, setTargetId, setNumber } = command;
		const edited = await edit(stores, athleteId, { setTargetId }, (prescription, facts) =>
			updateSetTarget(
				prescription,
				facts,
				prescriptionExerciseId,
				setTargetId,
				target(command),
				setNumber
			)
		);
		return edited.ok ? { ok: true, command: 'update_set_target' } : edited;
	},

	async delete_set_target(stores, athleteId, { setTargetId }) {
		const edited = await edit(stores, athleteId, { setTargetId }, (prescription, facts) =>
			deleteSetTarget(prescription, facts, setTargetId)
		);
		return edited.ok ? { ok: true, command: 'delete_set_target' } : edited;
	},

	async set_working_target(stores, athleteId, command) {
		const { prescriptionExerciseId, setCount, reps, weight, weightUnit } = command;
		const edited = await edit(
			stores,
			athleteId,
			{ prescriptionExerciseId },
			(prescription, facts) =>
				setWorkingTarget(
					prescription,
					facts,
					prescriptionExerciseId,
					setPerformance(reps, weight, weightUnit),
					setCount
				)
		);
		return edited.ok ? { ok: true, command: 'set_working_target' } : edited;
	}
};

export function createWorkoutBuilder(unitOfWork: TrainingUnitOfWork) {
	return {
		execute<T extends CommandType>(
			athleteId: AthleteId,
			command: { type: T } & Commands[T]
		): Promise<WorkoutBuilderOutcome<T>> {
			return unitOfWork((stores) => handlers[command.type](stores, athleteId, command));
		}
	};
}
