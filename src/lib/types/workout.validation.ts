import { say } from '$lib/i18n/message';
import { z } from 'zod';

function isValidCalendarDate(value: string) {
	const [year, month, day] = value.split('-').map(Number);
	const date = new Date(Date.UTC(year, month - 1, day));
	return (
		date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
	);
}

const workoutDetails = z.object({
	name: z.string().trim().max(255, say('Name must be 255 characters or fewer.')).optional(),
	date: z
		.string()
		.regex(/^\d{4}-\d{2}-\d{2}$/, say('Enter a valid date.'))
		.refine(isValidCalendarDate, say('Enter a valid date.'))
		// A mistyped year such as 0202 or 2206 would stretch every chart over centuries.
		.refine((date) => date >= '1900' && date < '2100', say('Enter a year from 1900 to 2099.')),
	notes: z.string().trim().max(2000, say('Notes must be 2,000 characters or fewer.')).optional()
});

/** A workout starts with nothing but its day. */
export const createWorkoutSchema = workoutDetails.pick({ date: true }).extend({
	creationToken: z.string().uuid(say('Reload the page, then try again.'))
});

export const updateWorkoutSchema = workoutDetails.extend({
	workoutId: z.coerce.number().int().positive(say('Workout is required.'))
});

const optional = (number: z.ZodCoercedNumber) =>
	z.preprocess((value) => (value === '' || value === null ? undefined : value), number.optional());

const position = optional(z.coerce.number().int().min(0));
const load = optional(
	z.coerce
		.number()
		.min(0, say('Weight cannot be negative.'))
		.max(10_000, say('Weight must be 10,000 or less.'))
);
const rest = optional(
	z.coerce
		.number()
		.int(say('Rest must be in whole seconds.'))
		.min(0, say('Rest cannot be negative.'))
		.max(10_000, say('Rest must be 10,000 seconds or less.'))
);
const reps = z.coerce
	.number()
	.int(say('Reps must be a whole number.'))
	.min(0, say('Reps cannot be negative.'))
	.max(10_000, say('Reps must be 10,000 or fewer.'));

export const addExerciseSchema = z.object({
	exerciseId: z.coerce.number().int().positive(say('Choose an exercise.')),
	knownExerciseCount: z.coerce.number().int().min(0),
	order: position,
	notes: z.string().trim().max(1000, say('Notes must be 1,000 characters or fewer.')).optional()
});

export const createExerciseSchema = z.object({
	name: z
		.string()
		.trim()
		.min(2, say('Exercise name must be at least 2 characters.'))
		.max(255, say('Exercise name must be 255 characters or fewer.')),
	muscleGroup: z
		.string()
		.trim()
		.max(100, say('Muscle group must be 100 characters or fewer.'))
		.optional(),
	order: position
});

const setTarget = z.object({
	workoutExerciseId: z.coerce.number().int().positive(say('Exercise is required.')),
	reps,
	weight: load,
	weightUnit: z.enum(['kg', 'lb']),
	restTimeSeconds: rest
});

const setCount = z.coerce
	.number()
	.int(say('Sets must be a whole number.'))
	.min(1, say('Add at least one set.'))
	.max(20, say('Add up to 20 sets at a time.'));

export const addSetSchema = setTarget.extend({
	knownSetCount: z.coerce.number().int().min(0),
	setCount
});

export const workingTargetSchema = setTarget
	.pick({ workoutExerciseId: true, weight: true, weightUnit: true })
	.extend({
		reps: reps.min(1, say('Aim for at least one rep.')),
		setCount
	});

export const updateSetSchema = setTarget.extend({
	setId: z.coerce.number().int().positive(say('Set is required.')),
	setNumber: z.coerce.number().int().positive(say('Set number must be positive.'))
});

export const workoutExerciseMutationSchema = z.object({
	workoutExerciseId: z.coerce.number().int().positive(say('Exercise is required.'))
});

export const moveExerciseSchema = workoutExerciseMutationSchema.extend({
	order: z.coerce.number().int().positive(say('Choose a valid position.'))
});

export const setMutationSchema = z.object({
	setId: z.coerce.number().int().positive(say('Set is required.'))
});

export const workoutMutationSchema = z.object({
	workoutId: z.coerce.number().int().positive(say('Workout is required.'))
});

export const repeatWorkoutSchema = workoutMutationSchema.extend({
	repeatToken: z.string().uuid(say('Repeat request is invalid.')),
	date: workoutDetails.shape.date
});

export const liveSetSchema = setMutationSchema.extend({
	reps,
	weight: load,
	weightUnit: z.enum(['kg', 'lb'])
});

export type RepeatWorkoutSchemaType = z.infer<typeof repeatWorkoutSchema>;

export type CreateWorkoutSchema = typeof createWorkoutSchema;
export type CreateWorkoutSchemaType = z.infer<CreateWorkoutSchema>;
