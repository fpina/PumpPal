import type { SetPreviousPerformance, SetView } from '$lib/training/application/read-models';
import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import LiveSet from './LiveSet.svelte';

const none = { canActivate: false, canComplete: false, canSkip: false, canEdit: false };

function setView(change: Partial<SetView> = {}): SetView {
	return {
		id: 7,
		setNumber: 1,
		reps: 8,
		weight: 60,
		weightUnit: 'kg',
		restSeconds: 90,
		state: 'active',
		result: null,
		capabilities: { ...none, canComplete: true, canSkip: true },
		...change
	};
}

function lastTime(reps: number, weight: number | null, weightUnit: 'kg' | 'lb' = 'kg') {
	return { previous: { reps, weight, weightUnit }, comparison: null, personalBest: null };
}

describe('an active set', () => {
	it('starts from the Set Target and takes last time on request', async () => {
		render(LiveSet, { props: { target: setView(), history: lastTime(9, 135, 'lb') } });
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
		render(LiveSet, { props: { target: setView(), history } });
		expect(screen.queryByRole('button', { name: /Use last time/ })).not.toBeInTheDocument();
	});

	it('keeps what the Athlete typed when the page refreshes its data', async () => {
		const { rerender } = render(LiveSet, { props: { target: setView(), history: undefined } });
		await fireEvent.input(screen.getByLabelText('Reps'), { target: { value: '11' } });
		await rerender({ target: setView(), history: undefined });
		expect(screen.getByLabelText('Reps')).toHaveValue(11);
	});
});

it.each([
	['planned', 'Activate Set Target'],
	['skipped', 'Restore & start']
] as const)('says that a set is %s and how to start it', (state, action) => {
	render(LiveSet, {
		props: {
			target: setView({ state, capabilities: { ...none, canActivate: true } }),
			history: undefined
		}
	});
	expect(screen.getByRole('article')).toHaveTextContent(`1, ${state}`);
	expect(screen.getByRole('button', { name: action })).toBeEnabled();
	expect(screen.queryByLabelText('Reps')).not.toBeInTheDocument();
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
