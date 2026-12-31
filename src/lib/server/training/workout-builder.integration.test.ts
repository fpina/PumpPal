import { randomUUID } from 'node:crypto';
import { databaseTest } from '../../../../tests/harness/integration';
import { describe, expect } from 'vitest';
import { trainingQueries, trainingSessions, workoutBuilder } from '.';

describe('Workout Builder', () => {
	databaseTest('lists the newest prescriptions and every active session', async ({ harness }) => {
		const athlete = await harness.athlete();
		const ids = [];
		for (const date of ['2026-07-01', '2026-07-03', '2026-07-02']) {
			const created = await workoutBuilder.execute(athlete.id, {
				type: 'create_prescription',
				name: date,
				date
			});
			if (!created.ok) throw new Error(created.code);
			ids.push(created.prescriptionId);
		}
		await trainingSessions.start(athlete.id, ids[0]);

		const names = async (filter: { limit?: number; activeOnly?: boolean }) =>
			(await trainingQueries.listPrescriptions(athlete.id, filter)).map(({ name }) => name);
		expect(await names({ limit: 2 })).toEqual(['2026-07-03', '2026-07-02']);
		// Too old for the first page, and still there to resume.
		expect(await names({ activeOnly: true })).toEqual(['2026-07-01']);
		expect(await trainingQueries.countPrescriptions(athlete.id)).toBe(3);

		const other = await harness.athlete();
		expect(await trainingQueries.countPrescriptions(other.id)).toBe(0);
		expect(await trainingQueries.listPrescriptions(other.id, { activeOnly: true })).toEqual([]);
	});

	databaseTest(
		'creates a Workout Prescription through its command interface',
		async ({ harness }) => {
			const athlete = await harness.athlete();

			const outcome = await workoutBuilder.execute(athlete.id, {
				type: 'create_prescription',
				name: 'Strength day',
				date: '2026-07-14',
				notes: 'Controlled tempo'
			});

			expect(outcome).toEqual({
				ok: true,
				command: 'create_prescription',
				prescriptionId: expect.any(Number)
			});
			expect(await trainingQueries.listPrescriptions(athlete.id)).toMatchObject([
				{ name: 'Strength day', date: '2026-07-14', notes: 'Controlled tempo' }
			]);
		}
	);

	databaseTest(
		'distinguishes missing and locked Workout Prescriptions when updating',
		async ({ harness }) => {
			const athlete = await harness.athlete();
			const otherAthlete = await harness.athlete();
			const created = await workoutBuilder.execute(athlete.id, {
				type: 'create_prescription',
				name: 'Original',
				date: '2026-07-14'
			});
			if (!created.ok || created.command !== 'create_prescription') {
				throw new Error('Unexpected command outcome.');
			}

			expect(
				await workoutBuilder.execute(athlete.id, {
					type: 'update_prescription',
					prescriptionId: created.prescriptionId,
					name: 'Updated',
					date: '2026-07-15',
					notes: 'New notes'
				})
			).toEqual({ ok: true, command: 'update_prescription' });
			expect(await trainingQueries.listPrescriptions(athlete.id)).toMatchObject([
				{ name: 'Updated', date: '2026-07-15', notes: 'New notes' }
			]);

			expect(
				await workoutBuilder.execute(otherAthlete.id, {
					type: 'update_prescription',
					prescriptionId: created.prescriptionId,
					name: 'Unowned',
					date: '2026-07-15'
				})
			).toEqual({ ok: false, code: 'not_found' });

			await trainingSessions.start(athlete.id, created.prescriptionId);
			await trainingSessions.finish(athlete.id, created.prescriptionId);
			expect(
				await workoutBuilder.execute(athlete.id, {
					type: 'update_prescription',
					prescriptionId: created.prescriptionId,
					name: 'Too late',
					date: '2026-07-16'
				})
			).toEqual({ ok: false, code: 'invalid_transition' });
		}
	);

	databaseTest(
		'adds visible Catalog Exercises and isolates Custom Exercise conflicts by Athlete',
		async ({ harness }) => {
			const athlete = await harness.athlete();
			const otherAthlete = await harness.athlete();
			const catalogExercise = await harness.catalogExercise('Builder squat');
			const created = await workoutBuilder.execute(athlete.id, {
				type: 'create_prescription',
				name: 'Catalog day',
				date: '2026-07-14'
			});
			const otherCreated = await workoutBuilder.execute(otherAthlete.id, {
				type: 'create_prescription',
				name: 'Other catalog day',
				date: '2026-07-14'
			});
			if (!created.ok || created.command !== 'create_prescription') {
				throw new Error('Unexpected command outcome.');
			}
			if (!otherCreated.ok || otherCreated.command !== 'create_prescription') {
				throw new Error('Unexpected command outcome.');
			}

			expect(
				await workoutBuilder.execute(athlete.id, {
					type: 'add_prescription_exercise',
					prescriptionId: created.prescriptionId,
					exerciseId: catalogExercise.id,
					order: 1,
					notes: 'Pause at depth'
				})
			).toEqual({
				ok: true,
				command: 'add_prescription_exercise',
				prescriptionExerciseId: expect.any(Number)
			});

			const custom = await workoutBuilder.execute(athlete.id, {
				type: 'create_custom_exercise',
				prescriptionId: created.prescriptionId,
				name: '  Private   Press  ',
				muscleGroup: 'Chest',
				order: 2
			});
			expect(custom).toEqual({
				ok: true,
				command: 'create_custom_exercise',
				exerciseId: expect.any(Number),
				prescriptionExerciseId: expect.any(Number)
			});
			const athleteCatalog = await trainingQueries.listAvailableExercises(athlete.id);
			const otherCatalog = await trainingQueries.listAvailableExercises(otherAthlete.id);
			expect(athleteCatalog.map(({ name }) => name)).toContain('Private Press');
			expect(otherCatalog.map(({ name }) => name)).not.toContain('Private Press');

			expect(
				await workoutBuilder.execute(athlete.id, {
					type: 'create_custom_exercise',
					prescriptionId: created.prescriptionId,
					name: 'private press'
				})
			).toEqual({ ok: false, code: 'conflict', reason: 'custom_exercise_name' });
			if (!custom.ok || custom.command !== 'create_custom_exercise') {
				throw new Error('Unexpected command outcome.');
			}
			expect(
				await workoutBuilder.execute(otherAthlete.id, {
					type: 'add_prescription_exercise',
					prescriptionId: otherCreated.prescriptionId,
					exerciseId: custom.exerciseId
				})
			).toEqual({ ok: false, code: 'not_found' });
		}
	);

	databaseTest(
		'inserts a Prescription Exercise in the middle and keeps sibling order contiguous',
		async ({ harness }) => {
			const athlete = await harness.athlete();
			const squat = await harness.catalogExercise('Ordered squat');
			const press = await harness.catalogExercise('Ordered press');
			const row = await harness.catalogExercise('Ordered row');
			const created = await workoutBuilder.execute(athlete.id, {
				type: 'create_prescription',
				name: 'Ordered prescription',
				date: '2026-07-14'
			});
			if (!created.ok || created.command !== 'create_prescription') {
				throw new Error('Unexpected command outcome.');
			}

			for (const [exerciseId, order] of [
				[squat.id, 1],
				[row.id, 2],
				[press.id, 2]
			] as const) {
				const outcome = await workoutBuilder.execute(athlete.id, {
					type: 'add_prescription_exercise',
					prescriptionId: created.prescriptionId,
					exerciseId,
					order
				});
				expect(outcome.ok).toBe(true);
			}

			const prescription = await trainingQueries.get(athlete.id, created.prescriptionId);
			expect(
				prescription?.exercises.map(({ exercise, position }) => [exercise.name, position])
			).toEqual([
				['Ordered squat', 1],
				['Ordered press', 2],
				['Ordered row', 3]
			]);
		}
	);

	databaseTest(
		'inserts a Set Target in the middle and keeps sibling numbering contiguous',
		async ({ harness }) => {
			const athlete = await harness.athlete();
			const catalogExercise = await harness.catalogExercise('Ordered targets');
			const created = await workoutBuilder.execute(athlete.id, {
				type: 'create_prescription',
				name: 'Ordered targets',
				date: '2026-07-14'
			});
			if (!created.ok || created.command !== 'create_prescription') {
				throw new Error('Unexpected command outcome.');
			}
			const addedExercise = await workoutBuilder.execute(athlete.id, {
				type: 'add_prescription_exercise',
				prescriptionId: created.prescriptionId,
				exerciseId: catalogExercise.id
			});
			if (!addedExercise.ok || addedExercise.command !== 'add_prescription_exercise') {
				throw new Error('Unexpected command outcome.');
			}

			for (const [reps, setNumber] of [
				[5, 1],
				[15, 2],
				[10, 2]
			] as const) {
				const outcome = await workoutBuilder.execute(athlete.id, {
					type: 'add_set_target',
					prescriptionExerciseId: addedExercise.prescriptionExerciseId,
					setNumber,
					reps
				});
				expect(outcome.ok).toBe(true);
			}

			const prescription = await trainingQueries.get(athlete.id, created.prescriptionId);
			expect(
				prescription?.exercises[0].sets.map(({ reps, setNumber }) => [reps, setNumber])
			).toEqual([
				[5, 1],
				[10, 2],
				[15, 3]
			]);
		}
	);

	databaseTest(
		'inserts a Custom Exercise in the middle of a Workout Prescription',
		async ({ harness }) => {
			const athlete = await harness.athlete();
			const squat = await harness.catalogExercise('Custom order squat');
			const row = await harness.catalogExercise('Custom order row');
			const created = await workoutBuilder.execute(athlete.id, {
				type: 'create_prescription',
				name: 'Custom order prescription',
				date: '2026-07-14'
			});
			if (!created.ok || created.command !== 'create_prescription') {
				throw new Error('Unexpected command outcome.');
			}
			for (const [exerciseId, order] of [
				[squat.id, 1],
				[row.id, 2]
			] as const) {
				await workoutBuilder.execute(athlete.id, {
					type: 'add_prescription_exercise',
					prescriptionId: created.prescriptionId,
					exerciseId,
					order
				});
			}

			await workoutBuilder.execute(athlete.id, {
				type: 'create_custom_exercise',
				prescriptionId: created.prescriptionId,
				name: 'Custom order press',
				order: 2
			});

			const prescription = await trainingQueries.get(athlete.id, created.prescriptionId);
			expect(
				prescription?.exercises.map(({ exercise, position }) => [exercise.name, position])
			).toEqual([
				['Custom order squat', 1],
				['Custom order press', 2],
				['Custom order row', 3]
			]);
		}
	);

	databaseTest(
		'serializes concurrent Prescription Exercise and Set Target insertions',
		async ({ harness }) => {
			const athlete = await harness.athlete();
			const [squat, press] = await Promise.all(
				['Concurrent squat', 'Concurrent press'].map((name) => harness.catalogExercise(name))
			);
			const created = await workoutBuilder.execute(athlete.id, {
				type: 'create_prescription',
				name: 'Concurrent ordering',
				date: '2026-07-14'
			});
			if (!created.ok || created.command !== 'create_prescription') {
				throw new Error('Unexpected command outcome.');
			}

			const exerciseOutcomes = await Promise.all(
				[squat, press].map(({ id: exerciseId }) =>
					workoutBuilder.execute(athlete.id, {
						type: 'add_prescription_exercise',
						prescriptionId: created.prescriptionId,
						exerciseId,
						order: 1
					})
				)
			);
			expect(exerciseOutcomes).toEqual([
				{
					ok: true,
					command: 'add_prescription_exercise',
					prescriptionExerciseId: expect.any(Number)
				},
				{
					ok: true,
					command: 'add_prescription_exercise',
					prescriptionExerciseId: expect.any(Number)
				}
			]);
			const firstExercise = exerciseOutcomes[0];
			if (!firstExercise.ok || firstExercise.command !== 'add_prescription_exercise') {
				throw new Error('Unexpected command outcome.');
			}

			const targetOutcomes = await Promise.all(
				[5, 10].map((reps) =>
					workoutBuilder.execute(athlete.id, {
						type: 'add_set_target',
						prescriptionExerciseId: firstExercise.prescriptionExerciseId,
						setNumber: 1,
						reps
					})
				)
			);
			expect(targetOutcomes.every(({ ok }) => ok)).toBe(true);

			const prescription = await trainingQueries.get(athlete.id, created.prescriptionId);
			expect(prescription?.exercises.map(({ position }) => position)).toEqual([1, 2]);
			expect(prescription?.exercises.map(({ exercise }) => exercise.name).sort()).toEqual([
				'Concurrent press',
				'Concurrent squat'
			]);
			const concurrentTargets = prescription?.exercises.find(
				({ id }) => id === firstExercise.prescriptionExerciseId
			)?.sets;
			expect(concurrentTargets?.map(({ setNumber }) => setNumber)).toEqual([1, 2]);
			expect(concurrentTargets?.map(({ reps }) => reps).sort((a, b) => a - b)).toEqual([5, 10]);
		}
	);

	databaseTest(
		'moves a Prescription Exercise and repositions its siblings',
		async ({ harness }) => {
			const athlete = await harness.athlete();
			const exercises = await Promise.all(
				['Move squat', 'Move press', 'Move row'].map((name) => harness.catalogExercise(name))
			);
			const created = await workoutBuilder.execute(athlete.id, {
				type: 'create_prescription',
				name: 'Move prescription',
				date: '2026-07-14'
			});
			if (!created.ok || created.command !== 'create_prescription') {
				throw new Error('Unexpected command outcome.');
			}
			const prescriptionExerciseIds: number[] = [];
			for (const exercise of exercises) {
				const outcome = await workoutBuilder.execute(athlete.id, {
					type: 'add_prescription_exercise',
					prescriptionId: created.prescriptionId,
					exerciseId: exercise.id
				});
				if (!outcome.ok || outcome.command !== 'add_prescription_exercise') {
					throw new Error('Unexpected command outcome.');
				}
				prescriptionExerciseIds.push(outcome.prescriptionExerciseId);
			}

			expect(
				await workoutBuilder.execute(athlete.id, {
					type: 'move_prescription_exercise',
					prescriptionExerciseId: prescriptionExerciseIds[2],
					order: 1
				})
			).toEqual({ ok: true, command: 'move_prescription_exercise' });

			const prescription = await trainingQueries.get(athlete.id, created.prescriptionId);
			expect(
				prescription?.exercises.map(({ exercise, position }) => [exercise.name, position])
			).toEqual([
				['Move row', 1],
				['Move squat', 2],
				['Move press', 3]
			]);
		}
	);

	databaseTest(
		'moves and deletes middle siblings without leaving ordering gaps',
		async ({ harness }) => {
			const athlete = await harness.athlete();
			const exercises = await Promise.all(
				['Gapless squat', 'Gapless press', 'Gapless row'].map((name) =>
					harness.catalogExercise(name)
				)
			);
			const created = await workoutBuilder.execute(athlete.id, {
				type: 'create_prescription',
				name: 'Gapless deletion',
				date: '2026-07-14'
			});
			if (!created.ok || created.command !== 'create_prescription') {
				throw new Error('Unexpected command outcome.');
			}
			const prescriptionExerciseIds: number[] = [];
			for (const exercise of exercises) {
				const outcome = await workoutBuilder.execute(athlete.id, {
					type: 'add_prescription_exercise',
					prescriptionId: created.prescriptionId,
					exerciseId: exercise.id
				});
				if (!outcome.ok || outcome.command !== 'add_prescription_exercise') {
					throw new Error('Unexpected command outcome.');
				}
				prescriptionExerciseIds.push(outcome.prescriptionExerciseId);
			}

			const targetIds: number[] = [];
			for (const reps of [5, 10, 15]) {
				const outcome = await workoutBuilder.execute(athlete.id, {
					type: 'add_set_target',
					prescriptionExerciseId: prescriptionExerciseIds[0],
					setNumber: targetIds.length + 1,
					reps
				});
				if (!outcome.ok || outcome.command !== 'add_set_target') {
					throw new Error('Unexpected command outcome.');
				}
				targetIds.push(outcome.setTargetId);
			}
			expect(
				await workoutBuilder.execute(athlete.id, {
					type: 'update_set_target',
					prescriptionExerciseId: prescriptionExerciseIds[0],
					setTargetId: targetIds[2],
					setNumber: 1,
					reps: 15
				})
			).toEqual({ ok: true, command: 'update_set_target' });
			expect(
				await workoutBuilder.execute(athlete.id, {
					type: 'delete_set_target',
					setTargetId: targetIds[0]
				})
			).toEqual({ ok: true, command: 'delete_set_target' });
			expect(
				await workoutBuilder.execute(athlete.id, {
					type: 'remove_prescription_exercise',
					prescriptionExerciseId: prescriptionExerciseIds[1]
				})
			).toEqual({ ok: true, command: 'remove_prescription_exercise' });

			const prescription = await trainingQueries.get(athlete.id, created.prescriptionId);
			expect(
				prescription?.exercises.map(({ exercise, position }) => [exercise.name, position])
			).toEqual([
				['Gapless squat', 1],
				['Gapless row', 2]
			]);
			expect(
				prescription?.exercises[0].sets.map(({ reps, setNumber }) => [reps, setNumber])
			).toEqual([
				[15, 1],
				[10, 2]
			]);
		}
	);

	databaseTest(
		'stores one of everything however often an addition is retried',
		async ({ harness }) => {
			const athlete = await harness.athlete();
			const otherAthlete = await harness.athlete();
			const { id: exerciseId } = await harness.catalogExercise('Builder retry');
			const creation = {
				type: 'create_prescription',
				creationToken: crypto.randomUUID(),
				name: 'Weak signal',
				date: '2026-07-14'
			} as const;
			const attempts = await Promise.all(
				[1, 2, 3].map(() => workoutBuilder.execute(athlete.id, creation))
			);
			const [created] = attempts;
			if (!created.ok) throw new Error('Unexpected command outcome.');
			expect(attempts).toEqual([created, created, created]);
			const conflict = { ok: false, code: 'conflict', reason: 'creation_token' };
			expect(await workoutBuilder.execute(athlete.id, { ...creation, name: 'Other name' })).toEqual(
				conflict
			);
			expect(await workoutBuilder.execute(otherAthlete.id, creation)).toEqual(conflict);

			const { prescriptionId } = created;
			const [added, addedAgain] = await Promise.all(
				[1, 2].map(() =>
					workoutBuilder.execute(athlete.id, {
						type: 'add_prescription_exercise',
						prescriptionId,
						exerciseId,
						knownExerciseCount: 0
					})
				)
			);
			if (!added.ok) throw new Error('Unexpected command outcome.');
			expect(addedAgain).toEqual(added);
			const addition = {
				type: 'add_set_target',
				prescriptionExerciseId: added.prescriptionExerciseId,
				knownSetCount: 0,
				setCount: 3,
				reps: 8,
				weight: 72.5
			} as const;
			const [first, second] = await Promise.all(
				[1, 2].map(() => workoutBuilder.execute(athlete.id, addition))
			);
			expect(first).toMatchObject({ ok: true });
			expect(second).toEqual(first);
			expect(await workoutBuilder.execute(athlete.id, { ...addition, reps: 9 })).toEqual({
				ok: false,
				code: 'conflict',
				reason: 'set_targets'
			});
			const stored = await trainingQueries.get(athlete.id, prescriptionId);
			expect(stored?.exercises).toHaveLength(1);
			expect(stored?.exercises[0].sets).toHaveLength(3);
			expect(first).toMatchObject({ setTargetId: stored?.exercises[0].sets[0].id });
		}
	);

	databaseTest('owns Set Target creation, editing, and deletion', async ({ harness }) => {
		const athlete = await harness.athlete();
		const catalogExercise = await harness.catalogExercise('Builder row');
		const created = await workoutBuilder.execute(athlete.id, {
			type: 'create_prescription',
			name: 'Set Target day',
			date: '2026-07-14'
		});
		if (!created.ok || created.command !== 'create_prescription') {
			throw new Error('Unexpected command outcome.');
		}
		const addedExercise = await workoutBuilder.execute(athlete.id, {
			type: 'add_prescription_exercise',
			prescriptionId: created.prescriptionId,
			exerciseId: catalogExercise.id,
			order: 1
		});
		if (!addedExercise.ok || addedExercise.command !== 'add_prescription_exercise') {
			throw new Error('Unexpected command outcome.');
		}

		const addedTarget = await workoutBuilder.execute(athlete.id, {
			type: 'add_set_target',
			prescriptionExerciseId: addedExercise.prescriptionExerciseId,
			setNumber: 1,
			reps: 8,
			weight: 80,
			weightUnit: 'kg',
			restSeconds: 90
		});
		expect(addedTarget).toEqual({
			ok: true,
			command: 'add_set_target',
			setTargetId: expect.any(Number)
		});
		if (!addedTarget.ok || addedTarget.command !== 'add_set_target') {
			throw new Error('Unexpected command outcome.');
		}

		expect(
			await workoutBuilder.execute(athlete.id, {
				type: 'update_set_target',
				prescriptionExerciseId: addedExercise.prescriptionExerciseId,
				setTargetId: addedTarget.setTargetId,
				setNumber: 1,
				reps: 10,
				weight: 82.5,
				weightUnit: 'kg',
				restSeconds: 120
			})
		).toEqual({ ok: true, command: 'update_set_target' });
		const updated = await trainingQueries.get(athlete.id, created.prescriptionId);
		expect(updated?.exercises[0].sets[0]).toMatchObject({
			reps: 10,
			weight: 82.5,
			restSeconds: 120,
			state: 'planned'
		});

		expect(
			await workoutBuilder.execute(athlete.id, {
				type: 'delete_set_target',
				setTargetId: addedTarget.setTargetId
			})
		).toEqual({ ok: true, command: 'delete_set_target' });
		expect(
			(await trainingQueries.get(athlete.id, created.prescriptionId))?.exercises[0].sets
		).toHaveLength(0);
	});

	databaseTest(
		'owns Workout Prescription and Prescription Exercise removal rules',
		async ({ harness }) => {
			const athlete = await harness.athlete();
			const otherAthlete = await harness.athlete();
			const catalogExercise = await harness.catalogExercise('Builder deadlift');
			const created = await workoutBuilder.execute(athlete.id, {
				type: 'create_prescription',
				name: 'Disposable',
				date: '2026-07-14'
			});
			if (!created.ok || created.command !== 'create_prescription') {
				throw new Error('Unexpected command outcome.');
			}
			const addedExercise = await workoutBuilder.execute(athlete.id, {
				type: 'add_prescription_exercise',
				prescriptionId: created.prescriptionId,
				exerciseId: catalogExercise.id
			});
			if (!addedExercise.ok || addedExercise.command !== 'add_prescription_exercise') {
				throw new Error('Unexpected command outcome.');
			}

			expect(
				await workoutBuilder.execute(otherAthlete.id, {
					type: 'remove_prescription_exercise',
					prescriptionExerciseId: addedExercise.prescriptionExerciseId
				})
			).toEqual({ ok: false, code: 'not_found' });
			expect(
				await workoutBuilder.execute(athlete.id, {
					type: 'remove_prescription_exercise',
					prescriptionExerciseId: addedExercise.prescriptionExerciseId
				})
			).toEqual({ ok: true, command: 'remove_prescription_exercise' });
			expect(
				await workoutBuilder.execute(athlete.id, {
					type: 'delete_prescription',
					prescriptionId: created.prescriptionId
				})
			).toEqual({ ok: true, command: 'delete_prescription' });

			const locked = await workoutBuilder.execute(athlete.id, {
				type: 'create_prescription',
				name: 'Historical',
				date: '2026-07-14'
			});
			if (!locked.ok || locked.command !== 'create_prescription') {
				throw new Error('Unexpected command outcome.');
			}
			await trainingSessions.start(athlete.id, locked.prescriptionId);
			await trainingSessions.finish(athlete.id, locked.prescriptionId);
			expect(
				await workoutBuilder.execute(athlete.id, {
					type: 'delete_prescription',
					prescriptionId: locked.prescriptionId
				})
			).toEqual({ ok: false, code: 'invalid_transition' });
		}
	);

	databaseTest(
		'repeats Set Targets idempotently without copying Set Results',
		async ({ harness }) => {
			const athlete = await harness.athlete();
			const catalogExercise = await harness.catalogExercise('Builder bench press');
			const created = await workoutBuilder.execute(athlete.id, {
				type: 'create_prescription',
				name: 'Repeat source',
				date: '2026-07-14'
			});
			if (!created.ok || created.command !== 'create_prescription') {
				throw new Error('Unexpected command outcome.');
			}
			const addedExercise = await workoutBuilder.execute(athlete.id, {
				type: 'add_prescription_exercise',
				prescriptionId: created.prescriptionId,
				exerciseId: catalogExercise.id,
				order: 1
			});
			if (!addedExercise.ok || addedExercise.command !== 'add_prescription_exercise') {
				throw new Error('Unexpected command outcome.');
			}
			const addedTarget = await workoutBuilder.execute(athlete.id, {
				type: 'add_set_target',
				prescriptionExerciseId: addedExercise.prescriptionExerciseId,
				setNumber: 1,
				reps: 8,
				weight: 100,
				weightUnit: 'kg'
			});
			if (!addedTarget.ok || addedTarget.command !== 'add_set_target') {
				throw new Error('Unexpected command outcome.');
			}
			await trainingSessions.start(athlete.id, created.prescriptionId);
			await trainingSessions.activateSetTarget(
				athlete.id,
				created.prescriptionId,
				addedTarget.setTargetId
			);
			await trainingSessions.recordSetResult(athlete.id, created.prescriptionId, {
				setTargetId: addedTarget.setTargetId,
				reps: 10,
				weight: 105,
				weightUnit: 'kg'
			});

			const repeatToken = randomUUID();
			const repeat = () =>
				workoutBuilder.execute(athlete.id, {
					type: 'repeat_prescription' as const,
					prescriptionId: created.prescriptionId,
					repeatToken,
					date: '2026-07-15'
				});
			const [first, duplicate] = await Promise.all([repeat(), repeat()]);
			expect(first).toEqual({
				ok: true,
				command: 'repeat_prescription',
				prescriptionId: expect.any(Number)
			});
			expect(duplicate).toEqual(first);
			if (!first.ok || first.command !== 'repeat_prescription') {
				throw new Error('Unexpected command outcome.');
			}
			const otherSource = await workoutBuilder.execute(athlete.id, {
				type: 'create_prescription',
				name: 'Different repeat source',
				date: '2026-07-14'
			});
			if (!otherSource.ok || otherSource.command !== 'create_prescription') {
				throw new Error('Unexpected command outcome.');
			}
			expect(
				await workoutBuilder.execute(athlete.id, {
					type: 'repeat_prescription',
					prescriptionId: otherSource.prescriptionId,
					repeatToken,
					date: '2026-07-15'
				})
			).toEqual({ ok: false, code: 'conflict', reason: 'repeat_token' });
			const repeated = await trainingQueries.get(athlete.id, first.prescriptionId);
			expect(repeated?.exercises[0].sets[0]).toMatchObject({
				reps: 8,
				weight: 100,
				result: null,
				state: 'planned'
			});
		}
	);

	databaseTest(
		'repeats multiple Prescription Exercises and Set Targets in stable order',
		async ({ harness }) => {
			const athlete = await harness.athlete();
			const exercises = await Promise.all(
				['Repeat squat', 'Repeat press', 'Repeat row'].map((name) => harness.catalogExercise(name))
			);
			const source = await workoutBuilder.execute(athlete.id, {
				type: 'create_prescription',
				name: 'Ordered repeat source',
				date: '2026-07-14'
			});
			if (!source.ok || source.command !== 'create_prescription') {
				throw new Error('Unexpected command outcome.');
			}
			for (const [exerciseIndex, catalogExercise] of exercises.entries()) {
				const added = await workoutBuilder.execute(athlete.id, {
					type: 'add_prescription_exercise',
					prescriptionId: source.prescriptionId,
					exerciseId: catalogExercise.id
				});
				if (!added.ok || added.command !== 'add_prescription_exercise') {
					throw new Error('Unexpected command outcome.');
				}
				for (const [setIndex, reps] of [5, 10].entries()) {
					await workoutBuilder.execute(athlete.id, {
						type: 'add_set_target',
						prescriptionExerciseId: added.prescriptionExerciseId,
						setNumber: setIndex + 1,
						reps: reps + exerciseIndex
					});
				}
			}

			const repeated = await workoutBuilder.execute(athlete.id, {
				type: 'repeat_prescription',
				prescriptionId: source.prescriptionId,
				repeatToken: randomUUID(),
				date: '2026-07-15'
			});
			if (!repeated.ok || repeated.command !== 'repeat_prescription') {
				throw new Error('Unexpected command outcome.');
			}
			const prescription = await trainingQueries.get(athlete.id, repeated.prescriptionId);
			expect(
				prescription?.exercises.map(({ exercise, position, sets }) => ({
					name: exercise.name,
					position,
					sets: sets.map(({ setNumber, reps }) => [setNumber, reps])
				}))
			).toEqual([
				{
					name: 'Repeat squat',
					position: 1,
					sets: [
						[1, 5],
						[2, 10]
					]
				},
				{
					name: 'Repeat press',
					position: 2,
					sets: [
						[1, 6],
						[2, 11]
					]
				},
				{
					name: 'Repeat row',
					position: 3,
					sets: [
						[1, 7],
						[2, 12]
					]
				}
			]);
		}
	);

	databaseTest(
		'preserves completed Set Results while a Training Session remains active',
		async ({ harness }) => {
			const athlete = await harness.athlete();
			const catalogExercise = await harness.catalogExercise('Completed press');
			const created = await workoutBuilder.execute(athlete.id, {
				type: 'create_prescription',
				name: 'Active results',
				date: '2026-07-14'
			});
			if (!created.ok || created.command !== 'create_prescription') {
				throw new Error('Unexpected command outcome.');
			}
			const addedExercise = await workoutBuilder.execute(athlete.id, {
				type: 'add_prescription_exercise',
				prescriptionId: created.prescriptionId,
				exerciseId: catalogExercise.id
			});
			if (!addedExercise.ok || addedExercise.command !== 'add_prescription_exercise') {
				throw new Error('Unexpected command outcome.');
			}
			const addedTarget = await workoutBuilder.execute(athlete.id, {
				type: 'add_set_target',
				prescriptionExerciseId: addedExercise.prescriptionExerciseId,
				setNumber: 1,
				reps: 8,
				weight: 100,
				weightUnit: 'kg'
			});
			if (!addedTarget.ok || addedTarget.command !== 'add_set_target') {
				throw new Error('Unexpected command outcome.');
			}
			await trainingSessions.start(athlete.id, created.prescriptionId);
			await trainingSessions.activateSetTarget(
				athlete.id,
				created.prescriptionId,
				addedTarget.setTargetId
			);
			await trainingSessions.recordSetResult(athlete.id, created.prescriptionId, {
				setTargetId: addedTarget.setTargetId,
				reps: 9,
				weight: 102.5,
				weightUnit: 'kg'
			});

			expect(
				await workoutBuilder.execute(athlete.id, {
					type: 'update_set_target',
					prescriptionExerciseId: addedExercise.prescriptionExerciseId,
					setTargetId: addedTarget.setTargetId,
					setNumber: 1,
					reps: 12,
					weightUnit: 'kg'
				})
			).toEqual({ ok: false, code: 'invalid_transition' });
			expect(
				await workoutBuilder.execute(athlete.id, {
					type: 'delete_set_target',
					setTargetId: addedTarget.setTargetId
				})
			).toEqual({ ok: false, code: 'invalid_transition' });
			expect(
				await workoutBuilder.execute(athlete.id, {
					type: 'remove_prescription_exercise',
					prescriptionExerciseId: addedExercise.prescriptionExerciseId
				})
			).toEqual({ ok: false, code: 'invalid_transition' });
			expect(
				await workoutBuilder.execute(athlete.id, {
					type: 'delete_prescription',
					prescriptionId: created.prescriptionId
				})
			).toEqual({ ok: false, code: 'invalid_transition' });
			const session = await trainingQueries.get(athlete.id, created.prescriptionId);
			expect(session?.exercises[0].sets[0]).toMatchObject({
				reps: 8,
				result: { reps: 9 },
				state: 'completed'
			});
		}
	);

	databaseTest(
		'rejects Set Target edits after a Training Session becomes historical',
		async ({ harness }) => {
			const athlete = await harness.athlete();
			const catalogExercise = await harness.catalogExercise('Historical curl');
			const created = await workoutBuilder.execute(athlete.id, {
				type: 'create_prescription',
				name: 'Historical targets',
				date: '2026-07-14'
			});
			if (!created.ok || created.command !== 'create_prescription') {
				throw new Error('Unexpected command outcome.');
			}
			const addedExercise = await workoutBuilder.execute(athlete.id, {
				type: 'add_prescription_exercise',
				prescriptionId: created.prescriptionId,
				exerciseId: catalogExercise.id
			});
			if (!addedExercise.ok || addedExercise.command !== 'add_prescription_exercise') {
				throw new Error('Unexpected command outcome.');
			}
			const addedTarget = await workoutBuilder.execute(athlete.id, {
				type: 'add_set_target',
				prescriptionExerciseId: addedExercise.prescriptionExerciseId,
				setNumber: 1,
				reps: 8,
				weightUnit: 'kg'
			});
			if (!addedTarget.ok || addedTarget.command !== 'add_set_target') {
				throw new Error('Unexpected command outcome.');
			}
			await trainingSessions.start(athlete.id, created.prescriptionId);
			await trainingSessions.finish(athlete.id, created.prescriptionId);
			await trainingSessions.reopen(athlete.id, created.prescriptionId);

			expect(
				await workoutBuilder.execute(athlete.id, {
					type: 'update_set_target',
					prescriptionExerciseId: addedExercise.prescriptionExerciseId,
					setTargetId: addedTarget.setTargetId,
					setNumber: 1,
					reps: 12,
					weightUnit: 'kg'
				})
			).toEqual({ ok: false, code: 'invalid_transition' });
			expect(
				await workoutBuilder.execute(athlete.id, {
					type: 'delete_set_target',
					setTargetId: addedTarget.setTargetId
				})
			).toEqual({ ok: false, code: 'invalid_transition' });
		}
	);

	databaseTest('clears the load and rest of a Set Target', async ({ harness }) => {
		const athlete = await harness.athlete();
		const catalogExercise = await harness.catalogExercise('Pull-up');
		const created = await workoutBuilder.execute(athlete.id, {
			type: 'create_prescription',
			date: '2026-07-14'
		});
		if (!created.ok) throw new Error('Unexpected command outcome.');
		const addedExercise = await workoutBuilder.execute(athlete.id, {
			type: 'add_prescription_exercise',
			prescriptionId: created.prescriptionId,
			exerciseId: catalogExercise.id
		});
		if (!addedExercise.ok) throw new Error('Unexpected command outcome.');
		const { prescriptionExerciseId } = addedExercise;
		const addedTarget = await workoutBuilder.execute(athlete.id, {
			type: 'add_set_target',
			prescriptionExerciseId,
			setNumber: 1,
			reps: 8,
			weight: 10,
			restSeconds: 90
		});
		if (!addedTarget.ok) throw new Error('Unexpected command outcome.');

		await workoutBuilder.execute(athlete.id, {
			type: 'update_set_target',
			prescriptionExerciseId,
			setTargetId: addedTarget.setTargetId,
			setNumber: 1,
			reps: 8
		});

		const updated = await trainingQueries.get(athlete.id, created.prescriptionId);
		expect(updated?.exercises[0].sets[0]).toMatchObject({ weight: null, restSeconds: null });
	});
});
