import type { SetView, TrainingView } from '$lib/training/application/read-models';
import { render, screen } from '@testing-library/svelte';
import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Page from './+page.svelte';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function setView(id: number, state: SetView['state']): SetView {
	const isOpen = state !== 'completed';
	return {
		id,
		setNumber: id,
		reps: 8,
		weight: 60,
		weightUnit: 'kg',
		restSeconds: null,
		state,
		result: isOpen
			? null
			: { reps: 8, weight: 60, weightUnit: 'kg', completedAt: new Date('2026-07-08T10:05:00Z') },
		capabilities: {
			canActivate: isOpen && state !== 'active',
			canComplete: isOpen,
			canSkip: isOpen,
			canUndo: !isOpen,
			canEdit: isOpen
		}
	};
}

/** The live page of one exercise whose sets are in these states. */
function pageOf(...states: SetView['state'][]) {
	const workout: TrainingView = {
		id: 1,
		name: 'Push',
		date: '2026-07-08',
		notes: null,
		lifecycle: 'active',
		startedAt: new Date('2026-07-08T10:00:00Z'),
		finishedAt: null,
		durationSeconds: 0,
		restEndsAt: null,
		segmentCount: 1,
		exercises: [
			{
				id: 1,
				position: 1,
				notes: null,
				exercise: { id: 1, name: 'Bench press', muscleGroup: null },
				sets: states.map((state, index) => setView(index + 1, state)),
				capabilities: { canRemove: false }
			}
		]
	} as unknown as TrainingView;
	workout.capabilities = {
		canStart: false,
		canFinish: true,
		canReopen: false,
		canEditPrescription: true
	} as TrainingView['capabilities'];
	return {
		data: {
			user: null,
			language: 'en' as const,
			locale: 'en-US',
			newWorkoutToken: '00000000-0000-4000-8000-000000000009' as const,
			workout,
			performance: null,
			suggestions: {}
		},
		form: null
	};
}

const button = (name: RegExp) => screen.getByRole('button', { name });

describe('the live page', () => {
	it('opens only the set to do now', () => {
		render(Page, pageOf('completed', 'planned', 'planned'));
		expect(screen.getAllByRole('button', { name: /^Done/ })).toHaveLength(1);
		expect(screen.getAllByRole('article').map((set) => set.className)).toEqual([
			expect.not.stringContaining('next'),
			expect.stringContaining('next'),
			expect.not.stringContaining('next')
		]);
	});

	it('ignores the second half of a double tap after a set is done', async () => {
		const { rerender } = render(Page, pageOf('planned', 'planned', 'planned'));
		expect(button(/^Done/)).toBeEnabled();

		await rerender(pageOf('completed', 'planned', 'planned'));
		for (const name of [/^Done/, /^Undo set 1/, /^Set 3.*Do now/]) {
			expect(button(name)).toBeDisabled();
		}
		// The page may refresh meanwhile.
		await rerender(pageOf('completed', 'planned', 'planned'));
		vi.advanceTimersByTime(1_000);
		await tick();
		for (const name of [/^Done/, /^Undo set 1/, /^Set 3.*Do now/]) {
			expect(button(name)).toBeEnabled();
		}
	});
});
