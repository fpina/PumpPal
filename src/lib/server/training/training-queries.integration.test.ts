import type { AthleteId } from '$lib/training/domain/athlete-id';
import { describe, expect } from 'vitest';
import { databaseTest } from '../../../../tests/harness/integration';
import { train } from '../../../../tests/harness/training';
import { trainingQueries, trainingSessions, workoutBuilder } from '.';

async function finished(
	athleteId: AthleteId,
	{ name, date, exerciseIds }: { name?: string; date: string; exerciseIds: number[] }
) {
	const id = await train(
		athleteId,
		date,
		exerciseIds.map((exerciseId) => ({ exerciseId, results: [[8, 100]] }))
	);
	await workoutBuilder.execute(athleteId, {
		type: 'update_prescription',
		prescriptionId: id,
		name,
		date
	});
	await trainingSessions.finish(athleteId, id);
	return id;
}

describe('repeatable workouts', () => {
	databaseTest('are the finished ones of the Athlete, trained last first', async ({ harness }) => {
		const [athlete, other] = [await harness.athlete(), await harness.athlete()];
		const squat = (await harness.catalogExercise('Squat')).id;
		const bench = (await harness.catalogExercise('Bench')).id;

		// Trained first, although its Workout Date is later.
		const legs = await finished(athlete.id, {
			name: 'Legs',
			date: '2026-07-09',
			exerciseIds: [squat]
		});
		const push = await finished(athlete.id, {
			name: 'Push',
			date: '2026-07-08',
			exerciseIds: [squat, bench]
		});
		await finished(other.id, { name: 'Theirs', date: '2026-07-08', exerciseIds: [squat] });
		await finished(athlete.id, { name: 'Nothing in it', date: '2026-07-08', exerciseIds: [] });
		await train(athlete.id, '2026-07-08', [{ exerciseId: bench, results: [[5, 60]] }]);
		await workoutBuilder.execute(athlete.id, {
			type: 'create_prescription',
			name: 'Only planned',
			date: '2026-07-08'
		});

		expect(await trainingQueries.listRepeatable(athlete.id, 3)).toEqual([
			{ id: push, name: 'Push', date: '2026-07-08', exercises: ['Squat', 'Bench'] },
			{ id: legs, name: 'Legs', date: '2026-07-09', exercises: ['Squat'] }
		]);
		expect(await trainingQueries.listRepeatable(athlete.id, 1)).toMatchObject([{ id: push }]);
	});

	databaseTest('appear once, as they were trained last', async ({ harness }) => {
		const athlete = await harness.athlete();
		const squat = (await harness.catalogExercise('Squat')).id;
		const bench = (await harness.catalogExercise('Bench')).id;
		const date = '2026-07-08';

		await finished(athlete.id, { name: 'Push', date, exerciseIds: [bench] });
		await finished(athlete.id, { date, exerciseIds: [squat] });
		const push = await finished(athlete.id, { name: ' push ', date, exerciseIds: [bench, squat] });
		const unnamedBench = await finished(athlete.id, { date, exerciseIds: [bench] });
		const unnamedSquat = await finished(athlete.id, { date, exerciseIds: [squat] });

		const repeatable = await trainingQueries.listRepeatable(athlete.id, 10);
		expect(repeatable.map(({ id }) => id)).toEqual([unnamedSquat, unnamedBench, push]);
	});
});

databaseTest('a blank workout has nothing in it but its day', async ({ harness }) => {
	const [athlete, other] = [await harness.athlete(), await harness.athlete()];
	const date = '2026-07-08';
	const create = async (id: AthleteId, details: { name?: string; notes?: string } = {}) => {
		const created = await workoutBuilder.execute(id, {
			type: 'create_prescription',
			date,
			...details
		});
		if (!created.ok) throw new Error('Setup failed.');
		return created.prescriptionId;
	};
	await create(other.id);
	await create(athlete.id, { name: 'Push' });
	await create(athlete.id, { notes: 'Easy' });
	const started = await create(athlete.id);
	await trainingSessions.start(athlete.id, started);
	const filled = await create(athlete.id);
	await workoutBuilder.execute(athlete.id, {
		type: 'add_prescription_exercise',
		prescriptionId: filled,
		exerciseId: (await harness.catalogExercise()).id
	});
	expect(await trainingQueries.findBlank(athlete.id, date)).toBeNull();

	const blank = await create(athlete.id);
	expect(await trainingQueries.findBlank(athlete.id, date)).toBe(blank);
	expect(await trainingQueries.findBlank(athlete.id, '2026-07-09')).toBeNull();
});

databaseTest('the Exercise Catalog starts with what the Athlete used last', async ({ harness }) => {
	const [athlete, other] = [await harness.athlete(), await harness.athlete()];
	const popular = await harness.catalogExercise('Popular');
	const common = await harness.catalogExercise('Common');
	const rare = await harness.catalogExercise('Rare');
	const replaced = await harness.catalogExercise('Hack squat');
	const names = async (id: AthleteId) =>
		(await trainingQueries.listAvailableExercises(id)).map(({ name }) => name);
	const created = await workoutBuilder.execute(athlete.id, {
		type: 'create_prescription',
		date: '2026-07-08'
	});
	if (!created.ok) throw new Error('Setup failed.');
	for (const { id } of [rare, common, rare]) {
		await workoutBuilder.execute(athlete.id, {
			type: 'add_prescription_exercise',
			prescriptionId: created.prescriptionId,
			exerciseId: id
		});
	}
	expect(await names(athlete.id)).toEqual(['Rare', 'Common', 'Popular', 'Hack squat']);
	expect(await names(other.id)).toEqual(['Popular', 'Common', 'Rare', 'Hack squat']);

	// Their own exercise takes the place of a Catalog Exercise with the same name.
	await workoutBuilder.execute(athlete.id, {
		type: 'create_custom_exercise',
		prescriptionId: created.prescriptionId,
		name: 'HACK  squat'
	});
	const listed = await trainingQueries.listAvailableExercises(athlete.id);
	expect(listed.map(({ name }) => name)).toEqual(['HACK squat', 'Rare', 'Common', 'Popular']);
	expect(listed.map(({ id }) => id)).not.toContain(replaced.id);
	expect(popular.id).toBe(listed[3].id);
});

databaseTest('a new set starts from the unit and rest planned last', async ({ harness }) => {
	const [athlete, other] = [await harness.athlete(), await harness.athlete()];
	const exerciseId = (await harness.catalogExercise()).id;
	const plan = async (id: AthleteId, weightUnit: 'kg' | 'lb', restSeconds: number | null) => {
		const created = await workoutBuilder.execute(id, {
			type: 'create_prescription',
			date: '2026-07-08'
		});
		if (!created.ok) throw new Error('Setup failed.');
		const added = await workoutBuilder.execute(id, {
			type: 'add_prescription_exercise',
			prescriptionId: created.prescriptionId,
			exerciseId
		});
		if (!added.ok) throw new Error('Setup failed.');
		await workoutBuilder.execute(id, {
			type: 'add_set_target',
			prescriptionExerciseId: added.prescriptionExerciseId,
			reps: 8,
			weightUnit,
			restSeconds
		});
	};
	expect(await trainingQueries.newestSetTarget(athlete.id)).toBeNull();
	await plan(athlete.id, 'kg', 60);
	await plan(athlete.id, 'lb', 120);
	await plan(other.id, 'kg', null);
	expect(await trainingQueries.newestSetTarget(athlete.id)).toEqual({
		weightUnit: 'lb',
		restSeconds: 120
	});
});
