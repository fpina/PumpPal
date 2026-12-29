import type { AthleteId } from '$lib/training/domain/athlete-id';
import { db } from '$lib/server/db';
import {
	exercise,
	prescriptionExercise,
	setProgress,
	setResult,
	setTarget,
	trainingSegment,
	trainingSession,
	user,
	workoutPrescription
} from '$lib/server/db/schema';
import { databaseTest } from '../../../../tests/harness/integration';
import { eq } from 'drizzle-orm';
import { expect } from 'vitest';
import { trainingSessions, workoutBuilder } from '.';

async function createPrescription(athleteId: AthleteId, name: string) {
	const outcome = await workoutBuilder.execute(athleteId, {
		type: 'create_prescription',
		name,
		date: '2026-07-13'
	});
	if (!outcome.ok || outcome.command !== 'create_prescription') {
		throw new Error('Failed to create Workout Prescription for test setup.');
	}
	return outcome.prescriptionId;
}

async function addPrescriptionExercise(
	athleteId: AthleteId,
	prescriptionId: number,
	exerciseId: number
) {
	const outcome = await workoutBuilder.execute(athleteId, {
		type: 'add_prescription_exercise',
		prescriptionId,
		exerciseId
	});
	if (!outcome.ok || outcome.command !== 'add_prescription_exercise') {
		throw new Error('Failed to add Prescription Exercise for test setup.');
	}
	return outcome.prescriptionExerciseId;
}

databaseTest('Set Targets reject invalid persisted values', async ({ harness }) => {
	const athlete = await harness.athlete();
	const catalogExercise = await harness.catalogExercise();
	const prescriptionId = await createPrescription(athlete.id, 'Constraint workout');
	const prescriptionExerciseId = await addPrescriptionExercise(
		athlete.id,
		prescriptionId,
		catalogExercise.id
	);

	await expect(
		db
			.insert(setTarget)
			.values({
				prescriptionExerciseId,
				setNumber: 1,
				reps: -1
			})
			.returning()
	).rejects.toMatchObject({
		cause: { code: '23514', constraint_name: 'set_target_reps_nonnegative_check' }
	});
});

databaseTest(
	'Prescription Exercises reject duplicate sibling order from direct writes',
	async ({ harness }) => {
		const athlete = await harness.athlete();
		const firstExercise = await harness.catalogExercise('First ordered exercise');
		const duplicateExercise = await harness.catalogExercise('Duplicate ordered exercise');
		const prescriptionId = await createPrescription(athlete.id, 'Ordered constraint workout');
		await addPrescriptionExercise(athlete.id, prescriptionId, firstExercise.id);

		await expect(
			db.transaction(async (tx) => {
				await tx.insert(prescriptionExercise).values({
					prescriptionId,
					exerciseId: duplicateExercise.id,
					position: 1
				});
			})
		).rejects.toMatchObject({
			code: '23505',
			constraint_name: 'prescription_exercise_position_unique'
		});
	}
);

databaseTest(
	'Set Targets reject duplicate sibling numbers from direct writes',
	async ({ harness }) => {
		const athlete = await harness.athlete();
		const catalogExercise = await harness.catalogExercise('Uniquely numbered targets');
		const prescriptionId = await createPrescription(athlete.id, 'Set number constraint workout');
		const prescriptionExerciseId = await addPrescriptionExercise(
			athlete.id,
			prescriptionId,
			catalogExercise.id
		);
		await workoutBuilder.execute(athlete.id, {
			type: 'add_set_target',
			prescriptionExerciseId,
			setNumber: 1,
			reps: 8
		});

		await expect(
			db.transaction(async (tx) => {
				await tx.insert(setTarget).values({ prescriptionExerciseId, setNumber: 1, reps: 10 });
			})
		).rejects.toMatchObject({
			code: '23505',
			constraint_name: 'set_target_set_number_unique'
		});
	}
);

databaseTest(
	'Prescription Exercises reject ordering gaps from direct writes',
	async ({ harness }) => {
		const athlete = await harness.athlete();
		const prescriptionId = await createPrescription(athlete.id, 'Exercise gap constraint workout');
		const exerciseIds = await Promise.all(
			['Gap squat', 'Gap press', 'Gap row'].map(
				async (name) => (await harness.catalogExercise(name)).id
			)
		);
		const prescriptionExerciseIds: number[] = [];
		for (const exerciseId of exerciseIds) {
			prescriptionExerciseIds.push(
				await addPrescriptionExercise(athlete.id, prescriptionId, exerciseId)
			);
		}

		await expect(
			db.transaction(async (tx) => {
				await tx
					.update(prescriptionExercise)
					.set({ position: 4 })
					.where(eq(prescriptionExercise.id, prescriptionExerciseIds[2]));
			})
		).rejects.toMatchObject({
			code: '23514',
			constraint_name: 'prescription_exercise_position_contiguous'
		});
	}
);

databaseTest('Set Targets reject numbering gaps from direct writes', async ({ harness }) => {
	const athlete = await harness.athlete();
	const catalogExercise = await harness.catalogExercise('Target gap exercise');
	const prescriptionId = await createPrescription(athlete.id, 'Set gap constraint workout');
	const prescriptionExerciseId = await addPrescriptionExercise(
		athlete.id,
		prescriptionId,
		catalogExercise.id
	);
	const targetIds: number[] = [];
	for (const reps of [5, 10, 15]) {
		const outcome = await workoutBuilder.execute(athlete.id, {
			type: 'add_set_target',
			prescriptionExerciseId,
			setNumber: targetIds.length + 1,
			reps
		});
		if (!outcome.ok || outcome.command !== 'add_set_target') {
			throw new Error('Failed to add Set Target for test setup.');
		}
		targetIds.push(outcome.setTargetId);
	}

	await expect(
		db.transaction(async (tx) => {
			await tx.update(setTarget).set({ setNumber: 4 }).where(eq(setTarget.id, targetIds[2]));
		})
	).rejects.toMatchObject({
		code: '23514',
		constraint_name: 'set_target_set_number_contiguous'
	});
});

async function sessionIdOf(prescriptionId: number) {
	const [{ id }] = await db
		.select({ id: trainingSession.id })
		.from(trainingSession)
		.where(eq(trainingSession.prescriptionId, prescriptionId));
	return id;
}

databaseTest(
	'a Training Session cannot persist two open Training Segments',
	async ({ harness }) => {
		const athlete = await harness.athlete();
		const prescriptionId = await createPrescription(athlete.id, 'Segment invariant workout');
		await trainingSessions.start(athlete.id, prescriptionId);
		const trainingSessionId = await sessionIdOf(prescriptionId);

		await expect(
			db.insert(trainingSegment).values({ trainingSessionId, startedAt: new Date() })
		).rejects.toMatchObject({
			cause: { code: '23505', constraint_name: 'training_segment_one_open_per_session_unique' }
		});
	}
);

databaseTest('a Workout Prescription has at most one Training Session', async ({ harness }) => {
	const athlete = await harness.athlete();
	const prescriptionId = await createPrescription(athlete.id, 'Single session workout');
	await trainingSessions.start(athlete.id, prescriptionId);

	await expect(
		db
			.insert(trainingSession)
			.values({ prescriptionId, lifecycle: 'active', startedAt: new Date() })
	).rejects.toMatchObject({
		cause: { code: '23505', constraint_name: 'training_session_prescription_unique' }
	});
});

databaseTest(
	'a Training Session cannot persist two active Set Targets, or two results for one',
	async ({ harness }) => {
		const athlete = await harness.athlete();
		const catalogExercise = await harness.catalogExercise('Progress invariant exercise');
		const prescriptionId = await createPrescription(athlete.id, 'Progress invariant workout');
		const prescriptionExerciseId = await addPrescriptionExercise(
			athlete.id,
			prescriptionId,
			catalogExercise.id
		);
		const targets = await db
			.insert(setTarget)
			.values([1, 2].map((setNumber) => ({ prescriptionExerciseId, setNumber, reps: 8 })))
			.returning();
		await trainingSessions.start(athlete.id, prescriptionId);
		await trainingSessions.activateSetTarget(athlete.id, prescriptionId, targets[0].id);
		const trainingSessionId = await sessionIdOf(prescriptionId);

		await expect(
			db
				.insert(setProgress)
				.values({ trainingSessionId, setTargetId: targets[1].id, state: 'active' })
		).rejects.toMatchObject({
			cause: { code: '23505', constraint_name: 'set_progress_one_active_per_session_unique' }
		});

		await trainingSessions.recordSetResult(athlete.id, prescriptionId, {
			setTargetId: targets[0].id,
			reps: 8,
			weightUnit: 'kg'
		});
		const [recorded] = await db.select().from(setResult);
		await expect(db.insert(setResult).values(recorded)).rejects.toMatchObject({
			cause: { code: '23505' }
		});
	}
);

databaseTest(
	'deleting an Athlete removes their training and Custom Exercises, and nothing else',
	async ({ harness }) => {
		const catalogExercise = await harness.catalogExercise('Shared exercise');
		const [leaving, staying] = [await harness.athlete(), await harness.athlete()];
		for (const athlete of [leaving, staying]) {
			const prescriptionId = await createPrescription(athlete.id, 'Mixed workout');
			await addPrescriptionExercise(athlete.id, prescriptionId, catalogExercise.id);
			await workoutBuilder.execute(athlete.id, {
				type: 'create_custom_exercise',
				prescriptionId,
				name: 'Own exercise'
			});
			await trainingSessions.start(athlete.id, prescriptionId);
		}

		await db.delete(user).where(eq(user.id, leaving.id));

		expect(
			await db.select({ athleteId: workoutPrescription.athleteId }).from(workoutPrescription)
		).toEqual([{ athleteId: staying.id }]);
		expect(await db.select().from(trainingSession)).toHaveLength(1);
		expect(await db.select().from(exercise)).toHaveLength(2);
	}
);

databaseTest('an exercise in use cannot be deleted', async ({ harness }) => {
	const athlete = await harness.athlete();
	const catalogExercise = await harness.catalogExercise('Exercise in use');
	const prescriptionId = await createPrescription(athlete.id, 'Workout using it');
	await addPrescriptionExercise(athlete.id, prescriptionId, catalogExercise.id);

	await expect(
		db.transaction(async (tx) => {
			await tx.delete(exercise).where(eq(exercise.id, catalogExercise.id));
		})
	).rejects.toMatchObject({ code: '23503' });
});
