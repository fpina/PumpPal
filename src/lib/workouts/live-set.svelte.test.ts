import type { SetPreviousPerformance, SetView } from '$lib/training/application/read-models';
import type { TargetSuggestion } from '$lib/training/domain/target-suggestion';
import { fireEvent, render, screen } from '@testing-library/svelte';
import { tick } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import LiveSet from './LiveSet.svelte';

const none = {
	canActivate: false,
	canComplete: false,
	canSkip: false,
	canUndo: false,
	canEdit: false
};

function setView(change: Partial<SetView> = {}): SetView {
	return {
		id: 7,
		setNumber: 1,
		reps: 8,
		weight: 60,
		weightUnit: 'kg',
		restSeconds: 90,
		state: 'planned',
		result: null,
		capabilities: {
			canActivate: true,
			canComplete: true,
			canSkip: true,
			canUndo: false,
			canEdit: false
		},
		...change
	};
}

function lastTime(reps: number, weight: number | null, weightUnit: 'kg' | 'lb' = 'kg') {
	return { previous: { reps, weight, weightUnit }, comparison: null, personalBest: null };
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });

describe('the next set', () => {
	afterEach(() => vi.useRealTimers());

	it('is done with one tap and says what is recorded', () => {
		render(LiveSet, { props: { target: setView(), history: undefined, isNext: true } });
		expect(button('Done · 8 × 60 kg')).toBeEnabled();
		expect(screen.getByRole('article')).toHaveTextContent('1, next');
		expect(screen.queryByRole('button', { name: /Activate/ })).not.toBeInTheDocument();
	});

	it('is nudged without typing, in steps that suit the unit', async () => {
		render(LiveSet, { props: { target: setView(), history: undefined, isNext: true } });
		await fireEvent.click(button('1 rep less'));
		await fireEvent.click(button('2.5 kg more'));
		expect(button('Done · 7 × 62.5 kg')).toBeEnabled();

		await fireEvent.change(screen.getByLabelText('Unit'), { target: { value: 'lb' } });
		await fireEvent.click(button('5 lb more'));
		expect(button('Done · 7 × 67.5 lb')).toBeEnabled();
	});

	it('never goes below zero, and adds load to a bodyweight set', async () => {
		const target = setView({ reps: 1, weight: null });
		render(LiveSet, { props: { target, history: undefined, isNext: true } });
		await fireEvent.click(button('1 rep less'));
		expect(button('1 rep less')).toBeDisabled();
		expect(button('2.5 kg less')).toBeDisabled();
		await fireEvent.click(button('2.5 kg more'));
		expect(screen.getByLabelText('Load')).toHaveValue(2.5);
	});

	it('ignores the second half of a double tap on the set before it', async () => {
		vi.useFakeTimers();
		const props = { target: setView(), history: undefined };
		const { rerender } = render(LiveSet, { props: { ...props, isNext: false } });
		await rerender({ ...props, isNext: true });
		expect(button(/^Done/)).toBeDisabled();
		vi.advanceTimersByTime(1_000);
		await tick();
		expect(button(/^Done/)).toBeEnabled();
	});

	it('follows a target that changed elsewhere until the Athlete edits it', async () => {
		const props = { history: undefined, isNext: true };
		const { rerender } = render(LiveSet, { props: { ...props, target: setView() } });
		await rerender({ ...props, target: setView({ weight: 70 }) });
		expect(button('Done · 8 × 70 kg')).toBeEnabled();
	});

	it('starts from the Set Target and takes last time on request', async () => {
		render(LiveSet, {
			props: { target: setView(), history: lastTime(9, 135, 'lb'), isNext: true }
		});
		expect(screen.getByLabelText('Reps')).toHaveValue(8);

		const useLastTime = screen.getByRole('button', { name: 'Use last time: 9 × 135 lb' });
		await fireEvent.click(useLastTime);
		expect(screen.getByLabelText('Reps')).toHaveValue(9);
		expect(screen.getByLabelText('Load')).toHaveValue(135);
		expect(screen.getByLabelText('Unit')).toHaveValue('lb');
		expect(useLastTime).not.toBeInTheDocument();
	});

	it.each<[string, SetPreviousPerformance | undefined]>([
		['it equals the target', lastTime(8, 60)],
		['there is no result', { previous: null, comparison: null, personalBest: null }],
		['history is unavailable', undefined]
	])('does not offer last time when %s', (_, history) => {
		render(LiveSet, { props: { target: setView(), history, isNext: true } });
		expect(screen.queryByRole('button', { name: /Use last time/ })).not.toBeInTheDocument();
	});

	it('keeps what the Athlete typed when the page refreshes its data', async () => {
		const props = { history: undefined, isNext: true };
		const { rerender } = render(LiveSet, { props: { ...props, target: setView() } });
		await fireEvent.input(screen.getByLabelText('Reps'), { target: { value: '11' } });
		await rerender({ ...props, target: setView() });
		expect(screen.getByLabelText('Reps')).toHaveValue(11);
	});
});

describe('a suggested target', () => {
	const suggestion: TargetSuggestion = {
		kind: 'increase',
		target: { reps: 8, weight: 62.5, weightUnit: 'kg' },
		setCount: 2,
		reason: 'All target reps completed twice at 60 kg.'
	};
	const editable = { ...setView().capabilities, canEdit: true };
	const warmUp = setView({ id: 6, weight: 40, capabilities: editable });
	const first = setView({ id: 7, setNumber: 2, capabilities: editable });
	const second = setView({ id: 8, setNumber: 3, capabilities: editable });

	function show(target: SetView, sets: SetView[], advised: TargetSuggestion = suggestion) {
		const exercise = { id: 3, name: 'Bench press', muscleGroup: null };
		const entry = { id: 5, position: 1, notes: null, exercise, sets };
		const advice = {
			entry: { ...entry, capabilities: { canRemove: true } },
			suggestion: advised
		};
		render(LiveSet, { props: { target, history: undefined, isNext: true, advice } });
		return screen.queryByRole('button', { name: /^Use suggested/ });
	}

	it('is offered with its reason, for all working sets at once', () => {
		const accept = show(first, [warmUp, first, second])!;
		expect(accept).toHaveTextContent('Use suggested 8 × 62.5 kg for 2 sets');
		expect(screen.getByText(suggestion.reason)).toBeVisible();
		// Nothing changes until it is accepted.
		expect(button('Done · 8 × 60 kg')).toBeEnabled();
		expect(Object.fromEntries(new FormData(accept.closest('form')!))).toEqual({
			workoutExerciseId: '5',
			setCount: '2',
			reps: '8',
			weight: '62.5',
			weightUnit: 'kg'
		});
	});

	const planned = { ...first, weight: 62.5 };
	const done = setView({ id: 7, state: 'completed', capabilities: none });
	it.each<[string, SetView, SetView[], TargetSuggestion?]>([
		['during a warm-up', warmUp, [warmUp, first, second]],
		['when it is the target already', planned, [warmUp, planned]],
		['once a working set is done', second, [done, second]],
		['when there is none', first, [first], { kind: 'none', reason: 'Too early.' }]
	])('is not offered %s', (_, target, sets, advised) => {
		expect(show(target, sets, advised)).toBeNull();
		expect(screen.queryByText('Too early.')).toBeNull();
	});
});

it.each([
	['planned', 'Activate Set Target'],
	['skipped', 'Restore & start']
] as const)('says that a set is %s and how to start it', (state, action) => {
	render(LiveSet, {
		props: {
			target: setView({ state }),
			history: undefined
		}
	});
	expect(screen.getByRole('article')).toHaveTextContent(`1, ${state}`);
	expect(screen.getByRole('button', { name: action })).toBeEnabled();
	expect(screen.queryByLabelText('Reps')).not.toBeInTheDocument();
});

it('offers to undo the set that was recorded last', () => {
	const target = setView({
		state: 'completed',
		capabilities: { ...none, canUndo: true },
		result: { reps: 9, weight: 60, weightUnit: 'kg', completedAt: new Date(0) }
	});
	render(LiveSet, { props: { target, history: undefined } });
	expect(button('Undo set 1, 9 × 60 kg')).toBeEnabled();
});

it('shows a finished set as its result, with the target only when they differ', async () => {
	const completed = (reps: number) =>
		setView({
			state: 'completed',
			capabilities: none,
			result: { reps, weight: 60, weightUnit: 'kg', completedAt: new Date(0) }
		});
	const { rerender } = render(LiveSet, { props: { target: completed(9), history: undefined } });
	expect(screen.getByText('9 × 60 kg')).toBeVisible();
	expect(screen.getByText('Target 8 × 60 kg')).toBeVisible();
	expect(screen.queryAllByRole('button')).toHaveLength(0);

	await rerender({ target: completed(8), history: undefined });
	expect(screen.queryByText(/^Target/)).not.toBeInTheDocument();
});
