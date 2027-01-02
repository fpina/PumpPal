import { mkdtemp, readFile, rm, cp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { normalizeName } from '$lib/training/domain/exercise-catalog';
import {
	createEmptyTestDatabase,
	deriveTestDatabaseUrl,
	dropTestDatabase
} from '../../../../tests/harness/database';
import { databaseUrlFor } from '../../../../tests/harness/environment';

const LAST_COMBINED_MIGRATION = 14;
const databaseUrl = deriveTestDatabaseUrl(databaseUrlFor('integration'), 'split_schema');

let client: ReturnType<typeof postgres>;
let earlierMigrations: string;

/** Uses its own client, because Drizzle changes how the one it is given parses dates. */
async function migrateFrom(migrationsFolder: string) {
	const migrator = postgres(databaseUrl, { max: 1, onnotice: () => undefined });
	try {
		await migrate(drizzle(migrator), { migrationsFolder });
	} finally {
		await migrator.end();
	}
}

beforeEach(async () => {
	await createEmptyTestDatabase(databaseUrl);
	client = postgres(databaseUrl, { max: 1, onnotice: () => undefined });

	earlierMigrations = await mkdtemp(path.join(tmpdir(), 'pumppal-migrations-'));
	await cp('drizzle', earlierMigrations, { recursive: true });
	const journalPath = path.join(earlierMigrations, 'meta/_journal.json');
	const journal = JSON.parse(await readFile(journalPath, 'utf8'));
	journal.entries = journal.entries.filter(
		({ idx }: { idx: number }) => idx <= LAST_COMBINED_MIGRATION
	);
	await writeFile(journalPath, JSON.stringify(journal));
	await migrateFrom(earlierMigrations);
	await client`insert into "user" (id, name, email, email_verified, created_at, updated_at) values
		('ana', 'Ana', 'ana@example.com', true, now(), now()),
		('ben', 'Ben', 'ben@example.com', true, now(), now())`;
	await client`insert into exercise (name, normalized_name) values ('Squat', 'squat')`;
});

afterEach(async () => {
	await client.end();
	await dropTestDatabase(databaseUrl);
	await rm(earlierMigrations, { recursive: true });
});

const migrateToLatest = () => migrateFrom('drizzle');

/** One workout in each state an existing database can hold. */
async function seedCombinedWorkouts() {
	await client`insert into workout
		(id, user_id, name, date, notes, session_status, started_at, active_started_at, finished_at, duration_seconds, rest_ends_at, repeat_token, repeated_from_workout_id)
		values
		(5, 'ana', 'Planned', '2026-07-10', 'note', 'planned', null, null, null, null, null, null, null),
		(6, 'ana', 'Active', '2026-07-11', null, 'active', '2026-07-11T10:00Z', '2026-07-11T10:00Z', null, null, '2026-07-11T10:07Z', 'token', 5),
		(7, 'ben', 'Finished', '2026-07-12', null, 'finished', '2026-07-12T10:00Z', null, '2026-07-12T10:30Z', 1800, null, null, null),
		(8, 'ben', 'Reopened', '2026-07-13', null, 'active', '2026-07-13T10:00Z', '2026-07-13T18:00Z', '2026-07-13T10:10Z', 600, null, null, null),
		(9, 'ben', 'Logged by hand', '2026-07-01', null, 'planned', null, null, null, null, null, null, null)`;
	await client`insert into training_segment (workout_id, started_at, finished_at, duration_seconds) values
		(6, '2026-07-11T10:00Z', null, null),
		(7, '2026-07-12T10:00Z', '2026-07-12T10:30Z', 1800),
		(8, '2026-07-13T10:00Z', '2026-07-13T10:10Z', 600),
		(8, '2026-07-13T18:00Z', null, null)`;
	await client`insert into workout_exercise (id, workout_id, exercise_id, "order", notes) values
		(20, 5, 1, 1, 'Belt'), (21, 6, 1, 1, null), (22, 7, 1, 1, null), (23, 8, 1, 1, null), (24, 9, 1, 1, null)`;
	await client`insert into set
		(id, workout_exercise_id, set_number, reps, weight, weight_unit, rest_time_seconds, status, completed, actual_reps, actual_weight, actual_weight_unit, completed_at)
		values
		(30, 20, 1, 8, 100, 'kg', 90, 'planned', false, null, null, null, null),
		(31, 21, 1, 8, 100, 'kg', 90, 'completed', true, 9, 102.5, 'kg', '2026-07-11T10:05Z'),
		(32, 21, 2, 8, 225, 'lb', null, 'active', false, null, null, null, null),
		(33, 21, 3, 8, null, 'kg', null, 'skipped', false, null, null, null, null),
		(34, 22, 1, 5, 100, 'kg', null, 'completed', true, 0, null, 'kg', '2026-07-12T10:05Z'),
		(35, 22, 2, 5, 100, 'kg', null, 'planned', false, null, null, null, null),
		(36, 24, 1, 5, 60, 'kg', null, 'completed', true, 5, 60, 'kg', '2026-07-01T09:00Z')`;
}

describe('splitting the combined workout schema', () => {
	it('keeps every prescription, session, and result', async () => {
		await seedCombinedWorkouts();
		await migrateToLatest();

		expect(
			await client`select id, athlete_id, name, date::text, notes, repeat_token, repeated_from_id from workout_prescription order by id`
		).toMatchObject([
			{ id: 5, athlete_id: 'ana', name: 'Planned', date: '2026-07-10', notes: 'note' },
			{ id: 6, athlete_id: 'ana', repeat_token: 'token', repeated_from_id: 5 },
			{ id: 7, athlete_id: 'ben' },
			{ id: 8, athlete_id: 'ben' },
			{ id: 9, athlete_id: 'ben' }
		]);
		expect(
			await client`select prescription_id, lifecycle, started_at, finished_at, rest_ends_at,
				(select coalesce(sum(duration_seconds), 0)::int from training_segment where training_session_id = training_session.id) as duration,
				(select count(*)::int from training_segment where training_session_id = training_session.id) as segments
				from training_session order by prescription_id`
		).toEqual([
			{
				prescription_id: 6,
				lifecycle: 'active',
				started_at: new Date('2026-07-11T10:00Z'),
				finished_at: null,
				rest_ends_at: new Date('2026-07-11T10:07Z'),
				duration: 0,
				segments: 1
			},
			{
				prescription_id: 7,
				lifecycle: 'finished',
				started_at: new Date('2026-07-12T10:00Z'),
				finished_at: new Date('2026-07-12T10:30Z'),
				rest_ends_at: null,
				duration: 1800,
				segments: 1
			},
			{
				prescription_id: 8,
				lifecycle: 'active',
				started_at: new Date('2026-07-13T10:00Z'),
				finished_at: new Date('2026-07-13T10:10Z'),
				rest_ends_at: null,
				duration: 600,
				segments: 2
			},
			{
				prescription_id: 9,
				lifecycle: 'finished',
				started_at: new Date('2026-07-01T09:00Z'),
				finished_at: new Date('2026-07-01T09:00Z'),
				rest_ends_at: null,
				duration: 0,
				segments: 0
			}
		]);
		expect(
			await client`select set_target_id, state, reps, weight::float, weight_unit, completed_at
				from set_progress left join set_result on set_progress_id = set_progress.id order by set_target_id`
		).toMatchObject([
			{ set_target_id: 31, state: 'completed', reps: 9, weight: 102.5, weight_unit: 'kg' },
			{ set_target_id: 32, state: 'active', reps: null },
			{ set_target_id: 33, state: 'skipped', reps: null },
			{ set_target_id: 34, state: 'completed', reps: 0, weight: null },
			{ set_target_id: 36, state: 'completed', completed_at: new Date('2026-07-01T09:00Z') }
		]);
		expect(
			await client`select id, position, notes from prescription_exercise where id = 20`
		).toEqual([{ id: 20, position: 1, notes: 'Belt' }]);
		expect(
			await client`select id, set_number, weight::float, weight_unit, rest_seconds from set_target where id in (30, 32) order by id`
		).toEqual([
			{ id: 30, set_number: 1, weight: 100, weight_unit: 'kg', rest_seconds: 90 },
			{ id: 32, set_number: 2, weight: 225, weight_unit: 'lb', rest_seconds: null }
		]);
	});

	it('continues ids after the copied ones and removes the combined tables', async () => {
		await seedCombinedWorkouts();
		await migrateToLatest();

		const [{ id }] =
			await client`insert into workout_prescription (athlete_id, date) values ('ana', '2026-07-20') returning id`;
		expect(id).toBe(10);
		const tables =
			await client`select table_name from information_schema.tables where table_name in ('workout', 'workout_exercise', 'set')`;
		expect(tables).toHaveLength(0);
	});

	it('adds the common exercises beside the ones that are there', async () => {
		await client`insert into exercise (name, normalized_name, owner_id) values
			('Bench Press', 'bench press', null), ('deadlift', 'deadlift', 'ana')`;
		await migrateToLatest();

		expect(
			await client`select name, muscle_group, owner_id from exercise
				where normalized_name in ('squat', 'bench press', 'deadlift') order by id`
		).toEqual([
			{ name: 'Squat', muscle_group: null, owner_id: null },
			{ name: 'Bench Press', muscle_group: null, owner_id: null },
			{ name: 'deadlift', muscle_group: null, owner_id: 'ana' },
			{ name: 'Deadlift', muscle_group: 'Back', owner_id: null }
		]);
		const common =
			await client`select name, normalized_name, muscle_group from exercise where id > 3`;
		expect(common.length).toBeGreaterThan(40);
		for (const entry of common) {
			expect(entry.normalized_name).toBe(normalizeName(entry.name));
			expect(entry.muscle_group).toBeTruthy();
		}
	});

	it('changes nothing when the data contradicts itself', async () => {
		await seedCombinedWorkouts();
		await client`update workout set duration_seconds = 1 where id = 7`;

		await expect(migrateToLatest()).rejects.toMatchObject({
			cause: {
				message: expect.stringContaining('Elapsed Duration does not match its Training Segments')
			}
		});
		expect(await client`select count(*)::int from workout`).toEqual([{ count: 5 }]);
		expect(await client`select to_regclass('workout_prescription') as created`).toEqual([
			{ created: null }
		]);
	});
});
