import type { ExerciseView, SetDefaults, SetView } from '$lib/training/application/read-models';
import type { TargetSuggestion } from '$lib/training/domain/target-suggestion';
import type { ActionResult } from '@sveltejs/kit';
import { fireEvent, render, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
		capabilities: {
			canActivate: false,
			canComplete: false,
			canSkip: false,
			canUndo: false,
			canEdit: true
		},
		...change
	};
}

function show({
	sets = [setView()],
	editable = true,
	canRemove = true,
	suggestion = undefined as TargetSuggestion | undefined,
	setDefaults = null as SetDefaults | null
} = {}) {
	const entry: ExerciseView = {
		id: 3,
		position: 1,
		notes: null,
		exercise: { id: 1, name: 'Bench press', muscleGroup: 'Chest' },
		sets,
		capabilities: { canRemove }
	};
	return render(PrescriptionExercise, { entry, isLast: false, editable, suggestion, setDefaults });
}

/** Settles the last submission, because reading a real answer needs a running application. */
const server = vi.hoisted(() => ({ answer: null as ((result: ActionResult) => void) | null }));
vi.mock('$app/forms', async (original) => {
	const forms = await original<typeof import('$app/forms')>();
	const enhance: typeof forms.enhance = (form, submit) =>
		forms.enhance(form, async (submission) => {
			const settle = await submit?.(submission);
			server.answer = (result) =>
				settle?.({ ...submission, result, update: async () => {} } as never);
		});
	return { ...forms, enhance, applyAction: async () => {} };
});
const reject = (errors: Record<string, string[]>, values: Record<string, string>) =>
	server.answer?.({
		type: 'failure',
		status: 400,
		data: { message: 'Check the set details.', errors, values }
	});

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
		show({ sets: [setView(), setView({ id: 8, setNumber: 2 })] });
		await fireEvent.click(screen.getByRole('button', { name: 'Edit set 1 of Bench press' }));
		const reps = within(screen.getByRole('dialog')).getByLabelText('Reps');
		await fireEvent.click(screen.getByRole('button', { name: 'Save set' }));
		reject({ reps: ['Reps cannot be negative.'] }, { setId: '7' });
		await vi.waitFor(() => expect(reps).toBeInvalid());
		expect(within(screen.getByRole('dialog')).getByRole('alert')).toHaveTextContent(
			'Check the set'
		);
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
		expect(screen.getByLabelText('Sets')).toHaveValue(1);
		expect(screen.getByLabelText('Reps')).toHaveValue(8);
		expect(screen.getByLabelText('Unit')).toHaveValue('lb');
	});

	it('starts an exercise with three sets and the unit and rest of last time', async () => {
		show({ sets: [], setDefaults: { weightUnit: 'lb', restSeconds: 120 } });
		expect(screen.getByLabelText('Sets')).toHaveValue(3);
		expect(screen.getByLabelText('Reps')).toHaveValue(null);
		await fireEvent.input(screen.getByLabelText('Reps'), { target: { value: '8' } });
		submissions.mockClear();
		await fireEvent.click(screen.getByRole('button', { name: 'Add sets' }));
		expect(Object.fromEntries(submissions.mock.lastCall![0])).toEqual({
			workoutExerciseId: '3',
			knownSetCount: '0',
			setCount: '3',
			reps: '8',
			weight: '',
			weightUnit: 'lb',
			restTimeSeconds: '120'
		});
	});

	it('says why at the form and keeps everything that was typed when it is rejected', async () => {
		show();
		const typed = { Reps: '10001', Weight: '5', Unit: 'kg' };
		for (const [label, value] of Object.entries(typed)) {
			await fireEvent.input(screen.getByLabelText(label), { target: { value } });
			await fireEvent.change(screen.getByLabelText(label), { target: { value } });
		}
		const add = screen.getByRole('button', { name: 'Add set' });
		await fireEvent.click(add);
		reject(
			{ reps: ['Too many reps.'] },
			{ setCount: '1', reps: '10001', weight: '5', weightUnit: 'kg' }
		);
		expect(await within(add.closest('form')!).findByRole('alert')).toHaveTextContent('Check');
		expect(screen.getByLabelText('Reps')).toHaveValue(10001);
		expect(screen.getByLabelText('Reps')).toHaveAccessibleDescription('Too many reps.');
		expect(screen.getByLabelText('Unit')).toHaveValue('kg');
	});
});

it('offers nothing that the Workout Prescription no longer allows', () => {
	const frozen = {
		canActivate: false,
		canComplete: false,
		canSkip: false,
		canUndo: false,
		canEdit: false
	};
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

describe('a suggested target', () => {
	const suggestion: TargetSuggestion = {
		kind: 'increase',
		target: { reps: 8, weight: 65, weightUnit: 'lb' },
		setCount: 3,
		reason: 'All target reps completed twice at 60 lb.'
	};
	const sent = () => Object.fromEntries(submissions.mock.lastCall![0]);
	beforeEach(() => submissions.mockClear());

	it('is explained and changes nothing until it is accepted', async () => {
		show({ suggestion });
		expect(screen.getByText(suggestion.reason)).toBeInTheDocument();
		expect(submissions).not.toHaveBeenCalled();

		await fireEvent.click(screen.getByRole('button', { name: 'Use for 1 set' }));
		expect(submissions.mock.lastCall![1]).toBe('?/setWorkingTarget');
		expect(sent()).toMatchObject({ workoutExerciseId: '3', reps: '8', weight: '65' });
	});

	it('can be adjusted first', async () => {
		show({ suggestion });
		await fireEvent.click(screen.getByRole('button', { name: 'Adjust' }));
		await fireEvent.input(screen.getByLabelText('Load (lb)'), { target: { value: '62.5' } });
		await fireEvent.click(screen.getByRole('button', { name: 'Use for 1 set' }));
		expect(sent()).toMatchObject({ reps: '8', weight: '62.5', weightUnit: 'lb' });
	});

	it('can be ignored and brought back', async () => {
		show({ suggestion });
		await fireEvent.click(screen.getByRole('button', { name: 'Ignore' }));
		expect(screen.queryByText(suggestion.reason)).not.toBeInTheDocument();
		await fireEvent.click(screen.getByRole('button', { name: 'Show suggested target' }));
		expect(screen.getByText(suggestion.reason)).toBeInTheDocument();
		expect(submissions).not.toHaveBeenCalled();
	});

	it('names the sets it changes', () => {
		const warmUp = setView({ id: 6, weight: 40 });
		const { unmount } = show({ suggestion, sets: [warmUp, setView({ setNumber: 2 })] });
		expect(screen.getByRole('button', { name: 'Use for the heaviest set' })).toBeVisible();
		unmount();
		show({ suggestion, sets: [] });
		expect(screen.getByRole('button', { name: 'Add 3 sets' })).toBeVisible();
	});

	it('has nothing to accept when it is already the target', () => {
		show({ suggestion, sets: [setView({ weight: 65 })] });
		expect(screen.getByText(/Already your target/)).toBeVisible();
		expect(screen.queryByRole('button', { name: /^Use for/ })).not.toBeInTheDocument();
	});

	it('says why there is none', () => {
		show({ suggestion: { kind: 'none', reason: 'Not enough yet.' } });
		expect(screen.getByText('Not enough yet.', { exact: false })).toBeVisible();
	});
});
