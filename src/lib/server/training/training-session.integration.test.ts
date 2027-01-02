import type { AthleteId } from '$lib/training/domain/athlete-id';
import { db } from '$lib/server/db';
import { trainingSegment, trainingSession } from '$lib/server/db/schema';
import { asc, eq } from 'drizzle-orm';
import { databaseTest } from '../../../../tests/harness/integration';
import { describe, expect } from 'vitest';
import { trainingQueries, trainingSessions, workoutBuilder } from '.';

function segmentsOf(prescriptionId: number) {
	return db
		.select({
			startedAt: trainingSegment.startedAt,
			finishedAt: trainingSegment.finishedAt,
			durationSeconds: trainingSegment.durationSeconds
		})
		.from(trainingSegment)
		.innerJoin(trainingSession, eq(trainingSession.id, trainingSegment.trainingSessionId))
		.where(eq(trainingSession.prescriptionId, prescriptionId))
		.orderBy(asc(trainingSegment.id));
}

async function createPrescription(
	athleteId: AthleteId,
	data: { name?: string; date: string; notes?: string }
) {
	const outcome = await workoutBuilder.execute(athleteId, {
		type: 'create_prescription',
		...data
	});
	if (!outcome.ok || outcome.command !== 'create_prescription') {
		throw new Error('Failed to create Workout Prescription for test setup.');
	}
	return { id: outcome.prescriptionId };
}

async function addPrescriptionExercise(
	athleteId: AthleteId,
	data: { prescriptionId: number; exerciseId: number; order?: number; notes?: string }
) {
	const outcome = await workoutBuilder.execute(athleteId, {
		type: 'add_prescription_exercise',
		prescriptionId: data.prescriptionId,
		exerciseId: data.exerciseId,
		order: data.order,
		notes: data.notes
	});
	if (!outcome.ok || outcome.command !== 'add_prescription_exercise') {
		throw new Error('Failed to add Prescription Exercise for test setup.');
	}
	return { id: outcome.prescriptionExerciseId };
}

async function addSetTarget(
	athleteId: AthleteId,
	data: {
		prescriptionExerciseId: number;
		setNumber: number;
		reps: number;
		weight?: number;
		weightUnit?: 'kg' | 'lb';
		restSeconds?: number;
	}
) {
	const outcome = await workoutBuilder.execute(athleteId, {
		type: 'add_set_target',
		prescriptionExerciseId: data.prescriptionExerciseId,
		setNumber: data.setNumber,
		reps: data.reps,
		weight: data.weight,
		weightUnit: data.weightUnit,
		restSeconds: data.restSeconds
	});
	if (!outcome.ok || outcome.command !== 'add_set_target') {
		throw new Error('Failed to add Set Target for test setup.');
	}
	return { id: outcome.setTargetId };
}

describe('Training Session lifecycle', () => {
	databaseTest(
		'starts a planned Training Session and exposes its available actions',
		async ({ harness }) => {
			const athlete = await harness.athlete();
			const prescription = await createPrescription(athlete.id, {
				name: 'Lifecycle session',
				date: '2026-07-13'
			});

			const planned = await trainingQueries.get(athlete.id, prescription.id);
			expect(planned?.capabilities).toEqual({
				canStart: true,
				canResume: false,
				canFinish: false,
				canReopen: false,
				canEditPrescription: true,
				canDeletePrescription: true
			});

			expect(await trainingSessions.start(athlete.id, prescription.id)).toEqual({
				ok: true,
				transition: 'started'
			});

			const active = await trainingQueries.get(athlete.id, prescription.id);
			expect(active?.lifecycle).toBe('active');
			expect(active?.capabilities).toEqual({
				canStart: false,
				canResume: true,
				canFinish: true,
				canReopen: false,
				canEditPrescription: true,
				canDeletePrescription: true
			});
			expect(active?.segmentCount).toBe(1);
			expect(active?.activeSince).toEqual(active?.startedAt);
		}
	);

	databaseTest(
		'finishes an active Training Session and closes its active segment',
		async ({ harness }) => {
			const athlete = await harness.athlete();
			const prescription = await createPrescription(athlete.id, {
				name: 'Finish session',
				date: '2026-07-13'
			});
			await trainingSessions.start(athlete.id, prescription.id);

			expect(await trainingSessions.finish(athlete.id, prescription.id)).toEqual({
				ok: true,
				transition: 'finished'
			});

			const finished = await trainingQueries.get(athlete.id, prescription.id);
			expect(finished?.lifecycle).toBe('finished');
			expect(finished?.finishedAt).toBeInstanceOf(Date);
			expect(finished?.capabilities).toEqual({
				canStart: false,
				canResume: false,
				canFinish: false,
				canReopen: true,
				canEditPrescription: false,
				canDeletePrescription: false
			});
			expect(await segmentsOf(prescription.id)).toEqual([
				{
					startedAt: finished?.startedAt,
					finishedAt: finished?.finishedAt,
					durationSeconds: finished?.durationSeconds
				}
			]);
			expect(await trainingSessions.start(athlete.id, prescription.id)).toEqual({
				ok: false,
				code: 'invalid_transition'
			});
			expect(await trainingSessions.finish(athlete.id, prescription.id)).toEqual({
				ok: false,
				code: 'invalid_transition'
			});
		}
	);

	databaseTest(
		'reopens a finished Training Session by appending a segment',
		async ({ harness }) => {
			const athlete = await harness.athlete();
			const prescription = await createPrescription(athlete.id, {
				name: 'Reopen session',
				date: '2026-07-13'
			});
			await trainingSessions.start(athlete.id, prescription.id);
			await trainingSessions.finish(athlete.id, prescription.id);
			const firstFinish = await trainingQueries.get(athlete.id, prescription.id);

			expect(await trainingSessions.reopen(athlete.id, prescription.id)).toEqual({
				ok: true,
				transition: 'reopened'
			});

			const reopened = await trainingQueries.get(athlete.id, prescription.id);
			expect(reopened?.lifecycle).toBe('active');
			expect(reopened?.finishedAt).toEqual(firstFinish?.finishedAt);
			expect(reopened?.capabilities.canEditPrescription).toBe(false);
			expect(reopened?.segmentCount).toBe(2);
			const [first, second] = await segmentsOf(prescription.id);
			expect(first).toEqual({
				startedAt: firstFinish?.startedAt,
				finishedAt: firstFinish?.finishedAt,
				durationSeconds: firstFinish?.durationSeconds
			});
			expect(second).toMatchObject({ startedAt: reopened?.activeSince, finishedAt: null });
			expect(await trainingSessions.reopen(athlete.id, prescription.id)).toEqual({
				ok: false,
				code: 'invalid_transition'
			});
		}
	);

	databaseTest(
		'activates an available Set Target and exposes its next actions',
		async ({ harness }) => {
			const athlete = await harness.athlete();
			const exercise = await harness.catalogExercise();
			const prescription = await createPrescription(athlete.id, {
				name: 'Set activation',
				date: '2026-07-13'
			});
			const entry = await addPrescriptionExercise(athlete.id, {
				prescriptionId: prescription.id,
				exerciseId: exercise.id
			});
			const target = await addSetTarget(athlete.id, {
				prescriptionExerciseId: entry.id,
				setNumber: 1,
				reps: 8
			});
			await trainingSessions.start(athlete.id, prescription.id);

			expect(
				await trainingSessions.activateSetTarget(athlete.id, prescription.id, target.id)
			).toEqual({
				ok: true,
				transition: 'activated'
			});

			const active = await trainingQueries.get(athlete.id, prescription.id);
			expect(active?.exercises[0].sets[0]).toMatchObject({
				state: 'active',
				capabilities: { canActivate: false, canComplete: true, canSkip: true }
			});
		}
	);

	databaseTest.for([[true], [false]])(
		'completes a Set Target without changing its prescription (activated first: %s)',
		async ([activatedFirst], { harness }) => {
			const athlete = await harness.athlete();
			const exercise = await harness.catalogExercise();
			const prescription = await createPrescription(athlete.id, {
				name: 'Set completion',
				date: '2026-07-13'
			});
			const entry = await addPrescriptionExercise(athlete.id, {
				prescriptionId: prescription.id,
				exerciseId: exercise.id
			});
			const target = await addSetTarget(athlete.id, {
				prescriptionExerciseId: entry.id,
				setNumber: 1,
				reps: 8,
				weight: 100,
				weightUnit: 'kg',
				restSeconds: 90
			});
			await trainingSessions.start(athlete.id, prescription.id);
			if (activatedFirst) {
				await trainingSessions.activateSetTarget(athlete.id, prescription.id, target.id);
			}

			expect(
				await trainingSessions.recordSetResult(athlete.id, prescription.id, {
					setTargetId: target.id,
					reps: 9,
					weight: 102.5,
					weightUnit: 'kg'
				})
			).toEqual({ ok: true, transition: 'completed' });

			const completed = await trainingQueries.get(athlete.id, prescription.id);
			expect(completed?.exercises[0].sets[0]).toMatchObject({
				state: 'completed',
				reps: 8,
				weight: 100,
				result: { reps: 9, weight: 102.5, weightUnit: 'kg', completedAt: expect.any(Date) },
				capabilities: { canActivate: false, canComplete: false, canSkip: false }
			});
			expect(completed?.restEndsAt).toBeInstanceOf(Date);

			expect(
				await Promise.all([
					trainingSessions.dismissRest(athlete.id, prescription.id),
					trainingSessions.dismissRest(athlete.id, prescription.id)
				])
			).toEqual([
				{ ok: true, transition: 'rest_dismissed' },
				{ ok: true, transition: 'rest_dismissed' }
			]);
			expect((await trainingQueries.get(athlete.id, prescription.id))?.restEndsAt).toBeNull();
		}
	);

	databaseTest('undoes the last Set Result so it can be recorded again', async ({ harness }) => {
		const athlete = await harness.athlete();
		const exercise = await harness.catalogExercise();
		const prescription = await createPrescription(athlete.id, {
			name: 'Wrong tap',
			date: '2026-07-13'
		});
		const entry = await addPrescriptionExercise(athlete.id, {
			prescriptionId: prescription.id,
			exerciseId: exercise.id
		});
		const target = await addSetTarget(athlete.id, {
			prescriptionExerciseId: entry.id,
			setNumber: 1,
			reps: 8,
			restSeconds: 90
		});
		const undo = (athleteId = athlete.id) =>
			trainingSessions.undoSetResult(athleteId, prescription.id, target.id);
		const record = (reps: number) =>
			trainingSessions.recordSetResult(athlete.id, prescription.id, {
				setTargetId: target.id,
				reps,
				weightUnit: 'kg'
			});
		await trainingSessions.start(athlete.id, prescription.id);
		await record(8);

		const stranger = await harness.athlete();
		expect(await undo(stranger.id)).toEqual({ ok: false, code: 'not_found' });
		const recorded = await trainingQueries.get(athlete.id, prescription.id);
		expect(recorded?.exercises[0].sets[0].capabilities).toMatchObject({
			canUndo: true,
			canEdit: false
		});

		const undone = { ok: true, transition: 'undone' };
		expect(await Promise.all([undo(), undo()])).toEqual([undone, undone]);
		const open = await trainingQueries.get(athlete.id, prescription.id);
		expect(open?.restEndsAt).toBeNull();
		expect(open?.exercises[0].sets[0]).toMatchObject({
			state: 'active',
			result: null,
			capabilities: { canUndo: false, canEdit: true }
		});

		expect(await record(9)).toEqual({ ok: true, transition: 'completed' });
		const again = await trainingQueries.get(athlete.id, prescription.id);
		expect(again?.exercises[0].sets[0].result?.reps).toBe(9);

		await trainingSessions.finish(athlete.id, prescription.id);
		await trainingSessions.reopen(athlete.id, prescription.id);
		expect(await undo()).toEqual({ ok: false, code: 'invalid_transition' });
	});

	databaseTest('skips and restores an unfinished Set Target', async ({ harness }) => {
		const athlete = await harness.athlete();
		const exercise = await harness.catalogExercise();
		const prescription = await createPrescription(athlete.id, {
			name: 'Skip target',
			date: '2026-07-13'
		});
		const entry = await addPrescriptionExercise(athlete.id, {
			prescriptionId: prescription.id,
			exerciseId: exercise.id
		});
		const target = await addSetTarget(athlete.id, {
			prescriptionExerciseId: entry.id,
			setNumber: 1,
			reps: 8
		});
		await trainingSessions.start(athlete.id, prescription.id);

		expect(await trainingSessions.skipSetTarget(athlete.id, prescription.id, target.id)).toEqual({
			ok: true,
			transition: 'skipped'
		});
		const skipped = await trainingQueries.get(athlete.id, prescription.id);
		expect(skipped?.exercises[0].sets[0]).toMatchObject({
			state: 'skipped',
			capabilities: { canActivate: true, canComplete: false, canSkip: false }
		});

		expect(
			await trainingSessions.activateSetTarget(athlete.id, prescription.id, target.id)
		).toEqual({
			ok: true,
			transition: 'activated'
		});
	});

	databaseTest(
		'serializes concurrent starts into one start and one resume',
		async ({ harness }) => {
			const athlete = await harness.athlete();
			const prescription = await createPrescription(athlete.id, {
				name: 'Concurrent start',
				date: '2026-07-13'
			});

			const outcomes = await Promise.all([
				trainingSessions.start(athlete.id, prescription.id),
				trainingSessions.start(athlete.id, prescription.id)
			]);
			expect(
				outcomes
					.filter((outcome) => outcome.ok)
					.map((outcome) => outcome.transition)
					.sort()
			).toEqual(['resumed', 'started']);

			const active = await trainingQueries.get(athlete.id, prescription.id);
			expect(active?.segmentCount).toBe(1);
			expect(active?.activeSince).toEqual(active?.startedAt);
		}
	);

	databaseTest(
		'returns typed outcomes for illegal and unowned lifecycle commands',
		async ({ harness }) => {
			const athlete = await harness.athlete();
			const otherAthlete = await harness.athlete();
			const prescription = await createPrescription(athlete.id, {
				name: 'Rejected transitions',
				date: '2026-07-13'
			});

			expect(await trainingSessions.finish(athlete.id, prescription.id)).toEqual({
				ok: false,
				code: 'invalid_transition'
			});
			expect(await trainingSessions.reopen(athlete.id, prescription.id)).toEqual({
				ok: false,
				code: 'invalid_transition'
			});
			expect(await trainingSessions.start(otherAthlete.id, prescription.id)).toEqual({
				ok: false,
				code: 'not_found'
			});
		}
	);

	databaseTest('enforces the complete Set Target transition matrix', async ({ harness }) => {
		const athlete = await harness.athlete();
		const exercise = await harness.catalogExercise();
		const prescription = await createPrescription(athlete.id, {
			name: 'Set transition matrix',
			date: '2026-07-13'
		});
		const entry = await addPrescriptionExercise(athlete.id, {
			prescriptionId: prescription.id,
			exerciseId: exercise.id
		});
		const target = await addSetTarget(athlete.id, {
			prescriptionExerciseId: entry.id,
			setNumber: 1,
			reps: 8
		});
		const result = { setTargetId: target.id, reps: 8, weight: null, weightUnit: 'kg' as const };
		const invalid = { ok: false, code: 'invalid_transition' };
		const alreadyRecorded = { ok: false, code: 'already_recorded' };

		expect(
			await trainingSessions.activateSetTarget(athlete.id, prescription.id, target.id)
		).toEqual(invalid);
		expect(await trainingSessions.recordSetResult(athlete.id, prescription.id, result)).toEqual(
			invalid
		);
		expect(await trainingSessions.skipSetTarget(athlete.id, prescription.id, target.id)).toEqual(
			invalid
		);
		expect(await trainingSessions.dismissRest(athlete.id, prescription.id)).toEqual(invalid);

		await trainingSessions.start(athlete.id, prescription.id);
		await trainingSessions.activateSetTarget(athlete.id, prescription.id, target.id);
		expect(
			await trainingSessions.activateSetTarget(athlete.id, prescription.id, target.id)
		).toEqual({
			ok: true,
			transition: 'activated'
		});
		expect(await trainingSessions.skipSetTarget(athlete.id, prescription.id, target.id)).toEqual({
			ok: true,
			transition: 'skipped'
		});
		expect(await trainingSessions.skipSetTarget(athlete.id, prescription.id, target.id)).toEqual({
			ok: true,
			transition: 'skipped'
		});
		expect(await trainingSessions.recordSetResult(athlete.id, prescription.id, result)).toEqual(
			invalid
		);

		await trainingSessions.activateSetTarget(athlete.id, prescription.id, target.id);
		await trainingSessions.recordSetResult(athlete.id, prescription.id, result);
		expect(
			await trainingSessions.activateSetTarget(athlete.id, prescription.id, target.id)
		).toEqual(alreadyRecorded);
		const recorded = await trainingQueries.get(athlete.id, prescription.id);
		expect(await trainingSessions.recordSetResult(athlete.id, prescription.id, result)).toEqual({
			ok: true,
			transition: 'completed'
		});
		expect(await trainingQueries.get(athlete.id, prescription.id)).toEqual(recorded);
		expect(
			await trainingSessions.recordSetResult(athlete.id, prescription.id, { ...result, reps: 9 })
		).toEqual(alreadyRecorded);
		expect(await trainingSessions.skipSetTarget(athlete.id, prescription.id, target.id)).toEqual(
			alreadyRecorded
		);
	});

	databaseTest(
		'serializes concurrent finishes into one finish and one rejection',
		async ({ harness }) => {
			const athlete = await harness.athlete();
			const prescription = await createPrescription(athlete.id, {
				name: 'Concurrent finish',
				date: '2026-07-13'
			});
			await trainingSessions.start(athlete.id, prescription.id);

			const outcomes = await Promise.all([
				trainingSessions.finish(athlete.id, prescription.id),
				trainingSessions.finish(athlete.id, prescription.id)
			]);
			expect(outcomes).toEqual(
				expect.arrayContaining([
					{ ok: true, transition: 'finished' },
					{ ok: false, code: 'invalid_transition' }
				])
			);

			const finished = await trainingQueries.get(athlete.id, prescription.id);
			expect(finished?.segmentCount).toBe(1);
			expect(finished?.activeSince).toBeNull();
		}
	);

	databaseTest(
		'serializes concurrent reopens into one reopen and one rejection',
		async ({ harness }) => {
			const athlete = await harness.athlete();
			const prescription = await createPrescription(athlete.id, {
				name: 'Concurrent reopen',
				date: '2026-07-13'
			});
			await trainingSessions.start(athlete.id, prescription.id);
			await trainingSessions.finish(athlete.id, prescription.id);

			const outcomes = await Promise.all([
				trainingSessions.reopen(athlete.id, prescription.id),
				trainingSessions.reopen(athlete.id, prescription.id)
			]);
			expect(outcomes).toEqual(
				expect.arrayContaining([
					{ ok: true, transition: 'reopened' },
					{ ok: false, code: 'invalid_transition' }
				])
			);
			expect((await trainingQueries.get(athlete.id, prescription.id))?.segmentCount).toBe(2);
		}
	);

	databaseTest('serializes competing Set Target activations', async ({ harness }) => {
		const athlete = await harness.athlete();
		const exercise = await harness.catalogExercise();
		const prescription = await createPrescription(athlete.id, {
			name: 'Concurrent Set Targets',
			date: '2026-07-13'
		});
		const entry = await addPrescriptionExercise(athlete.id, {
			prescriptionId: prescription.id,
			exerciseId: exercise.id
		});
		const first = await addSetTarget(athlete.id, {
			prescriptionExerciseId: entry.id,
			setNumber: 1,
			reps: 8
		});
		const second = await addSetTarget(athlete.id, {
			prescriptionExerciseId: entry.id,
			setNumber: 2,
			reps: 8
		});
		await trainingSessions.start(athlete.id, prescription.id);

		expect(
			await Promise.all([
				trainingSessions.activateSetTarget(athlete.id, prescription.id, first.id),
				trainingSessions.activateSetTarget(athlete.id, prescription.id, second.id)
			])
		).toEqual([
			{ ok: true, transition: 'activated' },
			{ ok: true, transition: 'activated' }
		]);
		const session = await trainingQueries.get(athlete.id, prescription.id);
		expect(session?.exercises[0].sets.filter((target) => target.state === 'active')).toHaveLength(
			1
		);
	});

	databaseTest('serializes Set Result recording against session finish', async ({ harness }) => {
		const athlete = await harness.athlete();
		const exercise = await harness.catalogExercise();
		const prescription = await createPrescription(athlete.id, {
			name: 'Concurrent result and finish',
			date: '2026-07-13'
		});
		const entry = await addPrescriptionExercise(athlete.id, {
			prescriptionId: prescription.id,
			exerciseId: exercise.id
		});
		const target = await addSetTarget(athlete.id, {
			prescriptionExerciseId: entry.id,
			setNumber: 1,
			reps: 8
		});
		await trainingSessions.start(athlete.id, prescription.id);
		await trainingSessions.activateSetTarget(athlete.id, prescription.id, target.id);

		const [finish, result] = await Promise.all([
			trainingSessions.finish(athlete.id, prescription.id),
			trainingSessions.recordSetResult(athlete.id, prescription.id, {
				setTargetId: target.id,
				reps: 9,
				weight: null,
				weightUnit: 'kg'
			})
		]);
		expect(finish).toEqual({ ok: true, transition: 'finished' });
		expect([
			{ ok: true, transition: 'completed' },
			{ ok: false, code: 'invalid_transition' }
		]).toContainEqual(result);
		const finished = await trainingQueries.get(athlete.id, prescription.id);
		expect(finished?.lifecycle).toBe('finished');
		expect(finished?.exercises[0].sets[0].state).not.toBe('active');
	});
});
