import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
	return { execute: vi.fn() };
});

vi.mock('$lib/server/training', () => ({
	workoutBuilder: { execute: mocks.execute },
	targetSuggestions: { forPrescription: vi.fn() },
	trainingQueries: { get: vi.fn(), listAvailableExercises: vi.fn() }
}));

import { actions } from '../../routes/workouts/[workoutId]/+page.server';

function addSetRequest() {
	const formData = new FormData();
	formData.set('workoutExerciseId', '1');
	formData.set('knownSetCount', '0');
	formData.set('setCount', '3');
	formData.set('reps', '8');
	formData.set('weight', '');
	formData.set('weightUnit', 'kg');
	formData.set('restTimeSeconds', '');
	formData.set('completed', '');

	return {
		request: new Request('http://localhost/workouts/1', { method: 'POST', body: formData }),
		params: { workoutId: '1' },
		locals: { user: { id: 'athlete-id' } }
	} as never;
}

describe('workout detail actions', () => {
	afterEach(() => {
		mocks.execute.mockReset();
		vi.restoreAllMocks();
	});

	it('maps a not-found command outcome without operational logging', async () => {
		const operationalLog = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		mocks.execute.mockResolvedValue({ ok: false, code: 'not_found' });

		const result = await actions.addSet(addSetRequest());

		expect(result).toMatchObject({
			status: 404,
			data: { message: 'That exercise is no longer in this workout.' }
		});
		expect(operationalLog).not.toHaveBeenCalled();
	});

	it('returns what was typed and the error of each field', async () => {
		const formData = new FormData();
		formData.set('workoutExerciseId', '1');
		formData.set('knownSetCount', '0');
		formData.set('setCount', '3');
		formData.set('reps', '-3');
		formData.set('weightUnit', 'lb');
		const result = await actions.addSet({
			request: new Request('http://localhost/workouts/1', { method: 'POST', body: formData }),
			params: { workoutId: '1' },
			locals: { user: { id: 'athlete-id' } }
		} as never);

		expect(result).toMatchObject({
			status: 400,
			data: {
				intent: 'addSet',
				errors: { reps: ['Reps cannot be negative.'] },
				values: { reps: '-3', weight: '', weightUnit: 'lb' }
			}
		});
		expect(mocks.execute).not.toHaveBeenCalled();
	});

	it('refuses a form that names another workout', async () => {
		const formData = new FormData();
		formData.set('workoutId', '2');
		const result = await actions.deleteWorkout({
			request: new Request('http://localhost/workouts/1', { method: 'POST', body: formData }),
			params: { workoutId: '1' },
			locals: { user: { id: 'athlete-id' } }
		} as never);

		expect(result).toMatchObject({ status: 400 });
		expect(mocks.execute).not.toHaveBeenCalled();
	});

	it('maps an invalid transition to a conflict response', async () => {
		const operationalLog = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		mocks.execute.mockResolvedValue({ ok: false, code: 'invalid_transition' });

		const result = await actions.addSet(addSetRequest());

		expect(result).toMatchObject({
			status: 409,
			data: { message: 'You have finished this workout, so its plan can no longer change.' }
		});
		expect(operationalLog).not.toHaveBeenCalled();
	});

	it('logs an unexpected failure and returns a generic server error', async () => {
		const operationalLog = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		mocks.execute.mockRejectedValue(new Error('Failed to add set.'));

		const result = await actions.addSet(addSetRequest());

		expect(result).toMatchObject({
			status: 500,
			data: { message: 'Could not add that. Please try again.' }
		});
		expect(JSON.parse(operationalLog.mock.calls[0][0] as string)).toMatchObject({
			event: 'operational_failure',
			operation: 'workout.add_set',
			message: 'Failed to add set.'
		});
	});
});
