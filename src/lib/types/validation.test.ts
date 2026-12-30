import { assert, describe, it } from 'vitest';
import { loginSchema, registerSchema } from './register.validation';
import {
	addSetSchema,
	createWorkoutSchema,
	liveSetSchema,
	repeatWorkoutSchema,
	setMutationSchema,
	updateSetSchema,
	updateWorkoutSchema,
	workoutExerciseMutationSchema
} from './workout.validation';

describe('authentication validation', () => {
	it('accepts a valid registration', () => {
		const result = registerSchema.safeParse({
			name: 'Ada',
			email: 'ada@example.com',
			password: 'correct horse battery staple',
			confirmPassword: 'correct horse battery staple'
		});

		assert.isTrue(result.success);
	});

	it('rejects mismatched passwords and invalid login email', () => {
		const registration = registerSchema.safeParse({
			name: 'Ada',
			email: 'ada@example.com',
			password: 'password one',
			confirmPassword: 'password two'
		});
		const login = loginSchema.safeParse({ email: 'not-an-email', password: 'secret' });

		assert.isFalse(registration.success);
		assert.isFalse(login.success);
	});
});

describe('workout validation', () => {
	it.each([
		['1900-01-01', true],
		['2099-12-31', true],
		['0202-12-20', false],
		['2206-12-20', false]
	])('checks the year of %s', (date, accepted) => {
		const workout = { creationToken: crypto.randomUUID(), date };
		assert.strictEqual(createWorkoutSchema.safeParse(workout).success, accepted);
		const repeat = { workoutId: '1', repeatToken: crypto.randomUUID(), date };
		assert.strictEqual(repeatWorkoutSchema.safeParse(repeat).success, accepted);
	});

	it.each([
		['reps', 'Reps must be 10,000 or fewer.'],
		['weight', 'Weight must be 10,000 or less.'],
		['restTimeSeconds', 'Rest must be 10,000 seconds or less.']
	])('says what is wrong with %s the database could not hold', (field, message) => {
		const set = {
			workoutExerciseId: '2',
			knownSetCount: '0',
			setNumber: '1',
			reps: '8',
			weightUnit: 'kg'
		};
		assert.isTrue(addSetSchema.safeParse({ ...set, [field]: '10000' }).success);
		const { error } = addSetSchema.safeParse({ ...set, [field]: '99999999999' });
		assert.deepEqual(error?.flatten().fieldErrors, { [field]: [message] });
	});

	it('accepts form-shaped workout and set values', () => {
		const workout = createWorkoutSchema.safeParse({
			creationToken: crypto.randomUUID(),
			name: 'Push day',
			date: '2026-07-11',
			notes: ''
		});
		const workoutSet = addSetSchema.safeParse({
			workoutExerciseId: '2',
			knownSetCount: '0',
			setNumber: '1',
			reps: '8',
			weight: '72.5',
			weightUnit: 'kg',
			restTimeSeconds: ''
		});

		assert.isTrue(workout.success);
		assert.isTrue(workoutSet.success);
		if (workoutSet.success) {
			assert.strictEqual(workoutSet.data.weight, 72.5);
			assert.isUndefined(workoutSet.data.restTimeSeconds);
		}
	});

	it('validates edit and delete mutation identifiers', () => {
		const workout = updateWorkoutSchema.safeParse({
			workoutId: '12',
			name: 'Updated pull day',
			date: '2026-07-12',
			notes: 'Felt strong'
		});
		const workoutSet = updateSetSchema.safeParse({
			setId: '8',
			workoutExerciseId: '5',
			setNumber: '2',
			reps: '10',
			weight: '',
			weightUnit: 'lb',
			restTimeSeconds: '90'
		});

		assert.isTrue(workout.success);
		assert.isTrue(workoutSet.success);
		assert.isTrue(setMutationSchema.safeParse({ setId: '3' }).success);
		assert.isTrue(workoutExerciseMutationSchema.safeParse({ workoutExerciseId: '4' }).success);
		assert.isFalse(setMutationSchema.safeParse({ setId: '0' }).success);
		assert.isFalse(workoutExerciseMutationSchema.safeParse({ workoutExerciseId: '-1' }).success);
	});

	it('rejects invalid workout edits and set values', () => {
		assert.isFalse(
			updateWorkoutSchema.safeParse({
				workoutId: '1',
				name: 'Impossible date',
				date: '2026-02-31',
				notes: ''
			}).success
		);
		assert.isFalse(
			updateSetSchema.safeParse({
				setId: '1',
				workoutExerciseId: '2',
				setNumber: '0',
				reps: '-1',
				weight: '-20',
				weightUnit: 'stone',
				restTimeSeconds: '-5'
			}).success
		);
	});

	it('validates idempotent repeat-workout requests', () => {
		assert.isTrue(
			repeatWorkoutSchema.safeParse({
				workoutId: '4',
				repeatToken: '9f1c83c6-0c20-4ad8-b5df-8ec982cfe0e8',
				date: '2026-07-13'
			}).success
		);
		assert.isFalse(
			repeatWorkoutSchema.safeParse({
				workoutId: '4',
				repeatToken: 'reused-token',
				date: '2026-07-13'
			}).success
		);
	});

	it('validates actual results recorded during a live workout', () => {
		const result = liveSetSchema.safeParse({
			setId: '7',
			reps: '9',
			weight: '82.5',
			weightUnit: 'kg'
		});

		assert.isTrue(result.success);
		if (result.success) assert.strictEqual(result.data.weight, 82.5);
		assert.isFalse(
			liveSetSchema.safeParse({ setId: '7', reps: '-1', weight: '', weightUnit: 'stone' }).success
		);
	});
});
