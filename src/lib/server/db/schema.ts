import {
	pgTable,
	serial,
	text,
	integer,
	numeric,
	date,
	timestamp,
	boolean,
	varchar,
	uniqueIndex,
	index,
	unique,
	check,
	type AnyPgColumn
} from 'drizzle-orm/pg-core';
import { relations, sql } from 'drizzle-orm';
import type { WeightUnit } from '../../training/domain/set-performance';

// --- Users ---
export const user = pgTable('user', {
	id: text('id').primaryKey(),
	name: text('name').notNull(),
	email: text('email').notNull().unique(),
	emailVerified: boolean('email_verified').notNull(),
	image: text('image'),
	createdAt: timestamp('created_at').notNull(),
	updatedAt: timestamp('updated_at').notNull()
});

export type User = typeof user.$inferSelect;

// --- Sessions ---
export const session = pgTable('session', {
	id: text('id').primaryKey(),
	expiresAt: timestamp('expires_at').notNull(),
	token: text('token').notNull().unique(),
	createdAt: timestamp('created_at').notNull(),
	updatedAt: timestamp('updated_at').notNull(),
	ipAddress: text('ip_address'),
	userAgent: text('user_agent'),
	userId: text('user_id')
		.notNull()
		.references(() => user.id, { onDelete: 'cascade' })
});

// --- Accounts ---
export const account = pgTable('account', {
	id: text('id').primaryKey(),
	accountId: text('account_id').notNull(),
	providerId: text('provider_id').notNull(),
	userId: text('user_id')
		.notNull()
		.references(() => user.id, { onDelete: 'cascade' }),
	accessToken: text('access_token'),
	refreshToken: text('refresh_token'),
	idToken: text('id_token'),
	accessTokenExpiresAt: timestamp('access_token_expires_at'),
	refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
	scope: text('scope'),
	password: text('password'),
	createdAt: timestamp('created_at').notNull(),
	updatedAt: timestamp('updated_at').notNull()
});

// --- Verifications ---
export const verification = pgTable('verification', {
	id: text('id').primaryKey(),
	identifier: text('identifier').notNull(),
	value: text('value').notNull(),
	expiresAt: timestamp('expires_at').notNull(),
	createdAt: timestamp('created_at'),
	updatedAt: timestamp('updated_at')
});

// --- Exercise Catalog ---
// Shared Catalog Exercises and Athlete-owned Custom Exercises
export const exercise = pgTable(
	'exercise',
	{
		id: serial('id').primaryKey(),
		ownerId: text('owner_id').references(() => user.id, { onDelete: 'cascade' }),
		name: varchar('name', { length: 255 }).notNull(),
		normalizedName: varchar('normalized_name', { length: 255 }).notNull(),
		description: text('description'),
		muscleGroup: varchar('muscle_group', { length: 100 }), // e.g., 'Chest', 'Legs', 'Back'
		createdAt: timestamp('created_at').defaultNow().notNull()
	},
	(table) => [
		uniqueIndex('exercise_catalog_normalized_name_unique')
			.on(table.normalizedName)
			.where(sql`${table.ownerId} is null`),
		uniqueIndex('exercise_owner_normalized_name_unique')
			.on(table.ownerId, table.normalizedName)
			.where(sql`${table.ownerId} is not null`)
	]
);

export type Exercise = typeof exercise.$inferSelect;

// --- Workout Prescriptions ---
// What an Athlete intends to perform. Nothing here records what happened.
export const workoutPrescription = pgTable(
	'workout_prescription',
	{
		id: serial('id').primaryKey(),
		athleteId: text('athlete_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		name: varchar('name', { length: 255 }),
		date: date('date', { mode: 'string' }).notNull(),
		notes: text('notes'),
		// Identifies one creation, whether or not it repeats another prescription.
		repeatToken: text('repeat_token'),
		repeatedFromId: integer('repeated_from_id').references(
			(): AnyPgColumn => workoutPrescription.id,
			{ onDelete: 'set null' }
		),
		createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull()
	},
	(table) => [
		uniqueIndex('workout_prescription_repeat_token_unique').on(table.repeatToken),
		index('workout_prescription_athlete_date_idx').on(
			table.athleteId,
			table.date.desc(),
			table.id.desc()
		)
	]
);

// Positions are contiguous within a prescription; see the deferred trigger in migration 0015.
export const prescriptionExercise = pgTable(
	'prescription_exercise',
	{
		id: serial('id').primaryKey(),
		prescriptionId: integer('prescription_id')
			.notNull()
			.references(() => workoutPrescription.id, { onDelete: 'cascade' }),
		// Checked at commit in the database, so deleting an Athlete can remove both sides in any order.
		exerciseId: integer('exercise_id')
			.notNull()
			.references(() => exercise.id, { onDelete: 'no action' }),
		position: integer('position').notNull(),
		notes: text('notes')
	},
	(table) => [
		// Deferrable in the database, which Drizzle cannot express.
		unique('prescription_exercise_position_unique').on(table.prescriptionId, table.position),
		index('prescription_exercise_exercise_idx').on(table.exerciseId),
		check('prescription_exercise_position_positive_check', sql`${table.position} > 0`)
	]
);

export const setTarget = pgTable(
	'set_target',
	{
		id: serial('id').primaryKey(),
		prescriptionExerciseId: integer('prescription_exercise_id')
			.notNull()
			.references(() => prescriptionExercise.id, { onDelete: 'cascade' }),
		setNumber: integer('set_number').notNull(),
		reps: integer('reps').notNull(),
		weight: numeric('weight', { precision: 8, scale: 2, mode: 'number' }),
		weightUnit: varchar('weight_unit', { length: 2 }).$type<WeightUnit>().default('kg').notNull(),
		restSeconds: integer('rest_seconds')
	},
	(table) => [
		// Deferrable in the database, which Drizzle cannot express.
		unique('set_target_set_number_unique').on(table.prescriptionExerciseId, table.setNumber),
		check('set_target_set_number_positive_check', sql`${table.setNumber} > 0`),
		check('set_target_reps_nonnegative_check', sql`${table.reps} >= 0`),
		check('set_target_weight_nonnegative_check', sql`${table.weight} >= 0`),
		check('set_target_weight_unit_check', sql`${table.weightUnit} in ('kg', 'lb')`),
		check('set_target_rest_nonnegative_check', sql`${table.restSeconds} >= 0`)
	]
);

// --- Training Sessions ---
// What an Athlete performed. A prescription without a row here has not been started.
export const trainingSession = pgTable(
	'training_session',
	{
		id: serial('id').primaryKey(),
		prescriptionId: integer('prescription_id')
			.notNull()
			.references(() => workoutPrescription.id, { onDelete: 'cascade' }),
		lifecycle: varchar('lifecycle', { length: 20 }).$type<'active' | 'finished'>().notNull(),
		startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
		finishedAt: timestamp('finished_at', { withTimezone: true }),
		restEndsAt: timestamp('rest_ends_at', { withTimezone: true })
	},
	(table) => [
		uniqueIndex('training_session_prescription_unique').on(table.prescriptionId),
		check('training_session_lifecycle_check', sql`${table.lifecycle} in ('active', 'finished')`),
		check(
			'training_session_finished_check',
			sql`${table.lifecycle} = 'active' or (${table.finishedAt} is not null and ${table.restEndsAt} is null)`
		)
	]
);

// Where a Set Target stands within a session. A target without a row here is still planned.
export const setProgress = pgTable(
	'set_progress',
	{
		id: serial('id').primaryKey(),
		trainingSessionId: integer('training_session_id')
			.notNull()
			.references(() => trainingSession.id, { onDelete: 'cascade' }),
		setTargetId: integer('set_target_id')
			.notNull()
			.references(() => setTarget.id, { onDelete: 'cascade' }),
		state: varchar('state', { length: 20 }).$type<'active' | 'completed' | 'skipped'>().notNull()
	},
	(table) => [
		uniqueIndex('set_progress_session_target_unique').on(
			table.trainingSessionId,
			table.setTargetId
		),
		uniqueIndex('set_progress_one_active_per_session_unique')
			.on(table.trainingSessionId)
			.where(sql`${table.state} = 'active'`),
		index('set_progress_set_target_idx').on(table.setTargetId),
		check('set_progress_state_check', sql`${table.state} in ('active', 'completed', 'skipped')`)
	]
);

export const setResult = pgTable(
	'set_result',
	{
		setProgressId: integer('set_progress_id')
			.primaryKey()
			.references(() => setProgress.id, { onDelete: 'cascade' }),
		reps: integer('reps').notNull(),
		weight: numeric('weight', { precision: 8, scale: 2, mode: 'number' }),
		weightUnit: varchar('weight_unit', { length: 2 }).$type<WeightUnit>().notNull(),
		completedAt: timestamp('completed_at', { withTimezone: true }).notNull()
	},
	(table) => [
		check('set_result_reps_nonnegative_check', sql`${table.reps} >= 0`),
		check('set_result_weight_nonnegative_check', sql`${table.weight} >= 0`),
		check('set_result_weight_unit_check', sql`${table.weightUnit} in ('kg', 'lb')`)
	]
);

export const trainingSegment = pgTable(
	'training_segment',
	{
		id: serial('id').primaryKey(),
		trainingSessionId: integer('training_session_id')
			.notNull()
			.references(() => trainingSession.id, { onDelete: 'cascade' }),
		startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
		finishedAt: timestamp('finished_at', { withTimezone: true }),
		durationSeconds: integer('duration_seconds'),
		createdAt: timestamp('created_at').defaultNow().notNull()
	},
	(table) => [
		uniqueIndex('training_segment_one_open_per_session_unique')
			.on(table.trainingSessionId)
			.where(sql`${table.finishedAt} is null`),
		index('training_segment_session_idx').on(table.trainingSessionId),
		check(
			'training_segment_completion_check',
			sql`(${table.finishedAt} is null and ${table.durationSeconds} is null) or (${table.finishedAt} is not null and ${table.durationSeconds} >= 0 and ${table.finishedAt} >= ${table.startedAt})`
		)
	]
);

// --- Relations, for reading one prescription or session with everything in it ---
export const workoutPrescriptionRelations = relations(workoutPrescription, ({ one, many }) => ({
	exercises: many(prescriptionExercise),
	session: one(trainingSession)
}));

export const prescriptionExerciseRelations = relations(prescriptionExercise, ({ one, many }) => ({
	prescription: one(workoutPrescription, {
		fields: [prescriptionExercise.prescriptionId],
		references: [workoutPrescription.id]
	}),
	exercise: one(exercise, {
		fields: [prescriptionExercise.exerciseId],
		references: [exercise.id]
	}),
	targets: many(setTarget)
}));

export const setTargetRelations = relations(setTarget, ({ one }) => ({
	prescriptionExercise: one(prescriptionExercise, {
		fields: [setTarget.prescriptionExerciseId],
		references: [prescriptionExercise.id]
	})
}));

export const trainingSessionRelations = relations(trainingSession, ({ one, many }) => ({
	prescription: one(workoutPrescription, {
		fields: [trainingSession.prescriptionId],
		references: [workoutPrescription.id]
	}),
	segments: many(trainingSegment),
	progress: many(setProgress)
}));

export const setProgressRelations = relations(setProgress, ({ one }) => ({
	session: one(trainingSession, {
		fields: [setProgress.trainingSessionId],
		references: [trainingSession.id]
	}),
	result: one(setResult)
}));

export const setResultRelations = relations(setResult, ({ one }) => ({
	progress: one(setProgress, {
		fields: [setResult.setProgressId],
		references: [setProgress.id]
	})
}));

export const trainingSegmentRelations = relations(trainingSegment, ({ one }) => ({
	session: one(trainingSession, {
		fields: [trainingSegment.trainingSessionId],
		references: [trainingSession.id]
	})
}));
