import type { ExerciseView, SetView } from '$lib/training/application/read-models';
import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FormFeedback } from './form-feedback';
import PrescriptionExercise from './PrescriptionExercise.svelte';

function setView(change: Partial<SetView> = {}): SetView {
	return {
		id: 7,
		setNumber: 1,
		reps: 8,
		weight: 60,
		weightUnit: 'lb',
		restSeconds: 90,
		state: 'planned',
		result: null,
		capabilities: { canActivate: false, canComplete: false, canSkip: false, canEdit: true },
		...change
	};
}

function show({
	sets = [setView()],
	editable = true,
	feedback = null as FormFeedback,
	canRemove = true
} = {}) {
	const entry: ExerciseView = {
		id: 3,
		position: 1,
		notes: null,
		exercise: { id: 1, name: 'Bench press', muscleGroup: 'Chest' },
		sets,
		capabilities: { canRemove }
	};
	return render(PrescriptionExercise, { entry, isLast: false, editable, feedback });
}

const submissions = vi.fn<(body: URLSearchParams, action: string) => void>();

beforeEach(() => {
	vi.stubGlobal(
		'fetch',
		vi.fn(async (url: URL, { body }: { body: URLSearchParams }) => {
			submissions(body, url.search);
			// Never settles, so no test depends on SvelteKit's navigation runtime.
			return new Promise(() => {});
		})
	);
});
afterEach(() => vi.unstubAllGlobals());

describe('editing a Set Target', () => {
	it('opens a named dialog holding the stored target', async () => {
		show();
		await fireEvent.click(screen.getByRole('button', { name: 'Edit set 1 of Bench press' }));

		const dialog = within(screen.getByRole('dialog', { name: 'Bench press: edit set 1' }));
		expect(dialog.getByLabelText('Reps')).toHaveValue(8);
		expect(dialog.getByLabelText('Weight')).toHaveValue(60);
		expect(dialog.getByLabelText('Unit')).toHaveValue('lb');
		expect(dialog.getByLabelText('Rest (sec)')).toHaveValue(90);
	});

	it('forgets an edit that was closed without saving', async () => {
		show();
		const open = () =>
			fireEvent.click(screen.getByRole('button', { name: 'Edit set 1 of Bench press' }));
		await open();
		await fireEvent.input(within(screen.getByRole('dialog')).getByLabelText('Reps'), {
			target: { value: '99' }
		});
		await fireEvent.click(screen.getByRole('button', { name: 'Close' }));
		await open();
		expect(within(screen.getByRole('dialog')).getByLabelText('Reps')).toHaveValue(8);
	});

	it('ties a rejected value to its field, and only in the form that was rejected', async () => {
		show({
			sets: [setView(), setView({ id: 8, setNumber: 2 })],
			feedback: {
				intent: 'updateSet',
				success: false,
				message: 'Check the set details.',
				errors: { reps: ['Reps cannot be negative.'] },
				values: { setId: '7' }
			}
		});
		await fireEvent.click(screen.getByRole('button', { name: 'Edit set 1 of Bench press' }));
		const reps = within(screen.getByRole('dialog')).getByLabelText('Reps');
		expect(reps).toBeInvalid();
		expect(reps).toHaveAccessibleDescription('Reps cannot be negative.');
		await fireEvent.click(screen.getByRole('button', { name: 'Close' }));

		await fireEvent.click(screen.getByRole('button', { name: 'Edit set 2 of Bench press' }));
		expect(within(screen.getByRole('dialog')).getByLabelText('Reps')).toBeValid();
	});
});

describe('destructive actions', () => {
	it('submits nothing until the question is confirmed', async () => {
		show();
		const remove = () => fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
		await remove();
		const question = await screen.findByRole('alertdialog', { name: 'Remove Bench press?' });
		await fireEvent.click(within(question).getByRole('button', { name: 'Cancel' }));
		expect(submissions).not.toHaveBeenCalled();

		await remove();
		await fireEvent.click(await screen.findByRole('button', { name: 'Remove exercise' }));
		await vi.waitFor(() => expect(submissions).toHaveBeenCalledTimes(1));
		const [body, action] = submissions.mock.calls[0];
		expect([action, body.get('workoutExerciseId')]).toEqual(['?/removeExercise', '3']);
	});
});

describe('adding a Set Target', () => {
	it('starts from the last set', () => {
		show();
		expect(screen.getByLabelText('Set')).toHaveValue(2);
		expect(screen.getByLabelText('Reps')).toHaveValue(8);
		expect(screen.getByLabelText('Unit')).toHaveValue('lb');
	});

	it('keeps everything that was typed when it is rejected', () => {
		show({
			feedback: {
				intent: 'addSet',
				success: false,
				message: 'Check the set details.',
				errors: { reps: ['Reps cannot be negative.'] },
				values: {
					workoutExerciseId: '3',
					setNumber: '2',
					reps: '-1',
					weight: '5',
					weightUnit: 'kg'
				}
			}
		});
		expect(screen.getByLabelText('Reps')).toHaveValue(-1);
		expect(screen.getByLabelText('Reps')).toHaveAccessibleDescription('Reps cannot be negative.');
		expect(screen.getByLabelText('Unit')).toHaveValue('kg');
	});
});

it('offers nothing that the Workout Prescription no longer allows', () => {
	const frozen = { canActivate: false, canComplete: false, canSkip: false, canEdit: false };
	show({
		editable: false,
		canRemove: false,
		sets: [setView({ state: 'skipped', capabilities: frozen })]
	});
	expect(screen.queryAllByRole('button')).toHaveLength(0);
	expect(screen.getByText('Skipped')).toBeVisible();
	expect(screen.getByText('Locked')).toBeVisible();
});

it('moves an exercise to the neighbouring position', async () => {
	show();
	expect(screen.getByRole('button', { name: 'Move Bench press up' })).toBeDisabled();
	await fireEvent.click(screen.getByRole('button', { name: 'Move Bench press down' }));
	await vi.waitFor(() => expect(submissions).toHaveBeenCalledTimes(1));
	expect(submissions.mock.calls[0][0].get('order')).toBe('2');
});
