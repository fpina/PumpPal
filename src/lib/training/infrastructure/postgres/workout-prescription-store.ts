import {
	prescriptionExercise,
	setTarget,
	trainingSession,
	workoutPrescription
} from '$lib/server/db/schema';
import { and, eq, inArray, sql, type SQL } from 'drizzle-orm';
import type { AthleteId } from '../../domain/athlete-id';
import type { SetTarget, WorkoutPrescription } from '../../domain/workout-prescription';
import type { PrescriptionLocator, WorkoutPrescriptionStore } from '../../application/ports';
import type { Transaction } from './database';
import { readTrainingGraph } from './graph';
import { toFacts, toPrescription } from './mappers';

async function prescriptionIdFor(tx: Transaction, locator: PrescriptionLocator) {
	if ('prescriptionId' in locator) return locator.prescriptionId;
	const query = tx
		.select({ prescriptionId: prescriptionExercise.prescriptionId })
		.from(prescriptionExercise)
		.$dynamic();
	const [entry] = await ('setTargetId' in locator
		? query
				.innerJoin(setTarget, eq(setTarget.prescriptionExerciseId, prescriptionExercise.id))
				.where(eq(setTarget.id, locator.setTargetId))
		: query.where(eq(prescriptionExercise.id, locator.prescriptionExerciseId)));
	return entry?.prescriptionId ?? null;
}

/** Takes the row lock that every command on this prescription or its session waits for. */
export async function lockPrescription(
	tx: Transaction,
	athleteId: AthleteId,
	prescriptionId: number
) {
	const [locked] = await tx
		.select({ id: workoutPrescription.id })
		.from(workoutPrescription)
		.where(
			and(eq(workoutPrescription.id, prescriptionId), eq(workoutPrescription.athleteId, athleteId))
		)
		.for('update');
	return locked !== undefined;
}

const targetValues = (prescriptionExerciseId: number, target: SetTarget, index: number) => ({
	prescriptionExerciseId,
	setNumber: index + 1,
	reps: target.reps,
	weight: target.weight,
	weightUnit: target.weightUnit,
	restSeconds: target.restSeconds
});

async function insertTargets(tx: Transaction, values: ReturnType<typeof targetValues>[]) {
	if (values.length === 0) return [];
	return tx.insert(setTarget).values(values).returning({
		id: setTarget.id,
		prescriptionExerciseId: setTarget.prescriptionExerciseId,
		setNumber: setTarget.setNumber
	});
}

/** `(id, order)` pairs as a table, so any reordering is one statement. */
function orderTable(entries: { id: number; order: number }[]): SQL {
	return sql`(values ${sql.join(
		entries.map(({ id, order }) => sql`(${id}::integer, ${order}::integer)`),
		sql`, `
	)}) as "next" ("id", "order")`;
}

const sameTarget = (one: SetTarget, other: SetTarget) =>
	one.reps === other.reps &&
	one.weight === other.weight &&
	one.weightUnit === other.weightUnit &&
	one.restSeconds === other.restSeconds;

export function workoutPrescriptionStore(tx: Transaction): WorkoutPrescriptionStore {
	return {
		async lock(athleteId, locator) {
			const id = await prescriptionIdFor(tx, locator);
			if (id === null || !(await lockPrescription(tx, athleteId, id))) return null;
			// Read after the lock is held: a part named by the locator may have moved or gone.
			const row = await readTrainingGraph(tx, id);
			if (!row) throw new Error('A locked Workout Prescription could not be read.');
			return { id, prescription: toPrescription(row), facts: toFacts(row.session) };
		},

		async add(athleteId, prescription, repeat) {
			const { name, date, notes, exercises } = prescription;
			const [created] = await tx
				.insert(workoutPrescription)
				.values({ athleteId, name, date, notes, ...repeat })
				.onConflictDoNothing({ target: workoutPrescription.repeatToken })
				.returning({ id: workoutPrescription.id });
			if (!created) return null;

			if (exercises.length > 0) {
				const entries = await tx
					.insert(prescriptionExercise)
					.values(
						exercises.map((entry, index) => ({
							prescriptionId: created.id,
							exerciseId: entry.exerciseId,
							position: index + 1,
							notes: entry.notes
						}))
					)
					.returning({ id: prescriptionExercise.id, position: prescriptionExercise.position });
				await insertTargets(
					tx,
					entries.flatMap(({ id, position }) =>
						exercises[position - 1].targets.map((target, index) => targetValues(id, target, index))
					)
				);
			}
			return created.id;
		},

		async findRepeat(athleteId, repeatToken) {
			const [existing] = await tx
				.select({
					id: workoutPrescription.id,
					date: workoutPrescription.date,
					repeatedFromId: workoutPrescription.repeatedFromId
				})
				.from(workoutPrescription)
				.where(
					and(
						eq(workoutPrescription.repeatToken, repeatToken),
						eq(workoutPrescription.athleteId, athleteId)
					)
				);
			return existing ?? null;
		},

		async save({ id: prescriptionId, prescription: previous }, next) {
			const { name, date, notes } = next;
			if (name !== previous.name || date !== previous.date || notes !== previous.notes) {
				await tx
					.update(workoutPrescription)
					.set({ name, date, notes })
					.where(eq(workoutPrescription.id, prescriptionId));
			}
			const exercises = await saveExercises(tx, prescriptionId, previous, next);
			return { ...next, exercises: await saveTargets(tx, previous, exercises) };
		},

		async remove({ id }) {
			await tx.delete(trainingSession).where(eq(trainingSession.prescriptionId, id));
			await tx.delete(workoutPrescription).where(eq(workoutPrescription.id, id));
		}
	};
}

type Exercises = WorkoutPrescription['exercises'];

/** Removes, inserts, and reorders. Existing Prescription Exercises never change otherwise. */
async function saveExercises(
	tx: Transaction,
	prescriptionId: number,
	previous: WorkoutPrescription,
	next: WorkoutPrescription
): Promise<(Exercises[number] & { id: number })[]> {
	const kept = new Set(next.exercises.map(({ id }) => id));
	const removed = previous.exercises.flatMap(({ id }) =>
		id !== null && !kept.has(id) ? [id] : []
	);
	if (removed.length > 0) {
		await tx.delete(prescriptionExercise).where(inArray(prescriptionExercise.id, removed));
	}

	const moved = next.exercises.flatMap(({ id }, index) =>
		id !== null && previous.exercises[index]?.id !== id ? [{ id, order: index + 1 }] : []
	);
	if (moved.length > 0) {
		await tx
			.update(prescriptionExercise)
			.set({ position: sql`"next"."order"` })
			.from(orderTable(moved))
			.where(sql`${prescriptionExercise.id} = "next"."id"`);
	}

	const saved = [];
	for (const [index, entry] of next.exercises.entries()) {
		if (entry.id !== null) {
			saved.push({ ...entry, id: entry.id });
			continue;
		}
		const [created] = await tx
			.insert(prescriptionExercise)
			.values({
				prescriptionId,
				exerciseId: entry.exerciseId,
				position: index + 1,
				notes: entry.notes
			})
			.returning({ id: prescriptionExercise.id });
		saved.push({ ...entry, id: created.id });
	}
	return saved;
}

async function saveTargets(
	tx: Transaction,
	previous: WorkoutPrescription,
	exercises: (Exercises[number] & { id: number })[]
): Promise<Exercises> {
	const before = new Map(
		previous.exercises.flatMap(({ targets }) =>
			targets.map((target, index) => [target.id, { target, setNumber: index + 1 }] as const)
		)
	);
	const keptExercises = new Set(exercises.map(({ id }) => id));
	const keptTargets = new Set(exercises.flatMap(({ targets }) => targets.map(({ id }) => id)));
	const removed = previous.exercises
		.filter(({ id }) => id !== null && keptExercises.has(id))
		.flatMap(({ targets }) =>
			targets.flatMap(({ id }) => (id !== null && !keptTargets.has(id) ? [id] : []))
		);
	if (removed.length > 0) await tx.delete(setTarget).where(inArray(setTarget.id, removed));

	const renumbered: { id: number; order: number }[] = [];
	const added: ReturnType<typeof targetValues>[] = [];
	for (const { id: exerciseId, targets } of exercises) {
		for (const [index, target] of targets.entries()) {
			const stored = before.get(target.id);
			if (target.id === null) {
				added.push(targetValues(exerciseId, target, index));
			} else if (stored && !sameTarget(stored.target, target)) {
				await tx
					.update(setTarget)
					.set(targetValues(exerciseId, target, index))
					.where(eq(setTarget.id, target.id));
			} else if (stored?.setNumber !== index + 1) {
				renumbered.push({ id: target.id, order: index + 1 });
			}
		}
	}
	if (renumbered.length > 0) {
		await tx
			.update(setTarget)
			.set({ setNumber: sql`"next"."order"` })
			.from(orderTable(renumbered))
			.where(sql`${setTarget.id} = "next"."id"`);
	}

	const created = await insertTargets(tx, added);
	return exercises.map((entry) => ({
		...entry,
		targets: entry.targets.map((target, index) =>
			target.id !== null
				? target
				: {
						...target,
						id:
							created.find(
								(row) => row.prescriptionExerciseId === entry.id && row.setNumber === index + 1
							)?.id ?? null
					}
		)
	}));
}
