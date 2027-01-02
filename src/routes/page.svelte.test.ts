import { describe, expect, test } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/svelte';
import Page from './+page.svelte';

const nothing = {
	user: null,
	language: 'en' as const,
	locale: 'en-US',
	newWorkoutToken: '00000000-0000-4000-8000-000000000009' as const,
	active: [],
	repeatable: [],
	workouts: [],
	total: 0,
	pages: 1
};
const pushToken = '00000000-0000-4000-8000-000000000001' as const;
const push = {
	id: 1,
	name: 'Push',
	date: '2026-07-08',
	exercises: ['Bench', 'Dip'],
	repeatToken: pushToken
};
const unnamed = {
	...push,
	id: 2,
	name: null,
	exercises: ['Squat'],
	repeatToken: '00000000-0000-4000-8000-000000000002' as const
};

describe('/+page.svelte', () => {
	test('welcomes an Athlete who has not trained yet', () => {
		render(Page, { data: nothing });
		expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Built by\s*the work\.$/);
		expect(screen.queryByRole('button', { name: /Train again/ })).toBeNull();
		const form = screen.getByRole('button', { name: 'Start training' }).closest('form')!;
		expect(Object.fromEntries(new FormData(form))).toEqual({
			creationToken: nothing.newWorkoutToken,
			date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/)
		});
	});

	test('offers each recent workout to train again', () => {
		render(Page, { data: { ...nothing, repeatable: [push, unnamed] } });
		expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Train again');
		expect(screen.getByText('Bench, Dip')).toBeVisible();
		expect(screen.getByRole('button', { name: 'Train again: Wednesday workout' })).toBeEnabled();

		const form = screen.getByRole('button', { name: 'Train again: Push' }).closest('form')!;
		expect(Object.fromEntries(new FormData(form))).toEqual({
			workoutId: '1',
			repeatToken: pushToken,
			date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/)
		});
	});

	test('offers only to resume while training', () => {
		const active = [{ ...push, notes: null, lifecycle: 'active' as const }];
		render(Page, { data: { ...nothing, active, repeatable: [unnamed] } });
		expect(screen.getByRole('link', { name: /Push.*Resume/ })).toBeVisible();
		expect(screen.queryByRole('button', { name: /Train again/ })).toBeNull();
	});
});
