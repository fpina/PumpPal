import { expect, test } from './fixtures';

test('an Athlete gets a suggested target after two good sessions and accepts it', async ({
	page,
	athlete
}) => {
	test.setTimeout(90_000);
	await athlete.register({ name: 'Suggestion Athlete', emailPrefix: 'suggestion' });

	await page.getByRole('link', { name: /New workout/i }).click();
	await page.getByRole('button', { name: /Save & build workout/i }).click();
	await page.getByLabel('Exercise name').fill('Back squat');
	await page.getByRole('button', { name: 'Create & add' }).click();
	await expect(page.getByText(/No suggested target\..*So far: 0\./)).toBeVisible();
	await page.getByLabel('Reps').fill('8');
	await page.getByLabel('Weight').fill('100');
	await page.getByRole('button', { name: 'Add set' }).click();
	await expect(page.locator('.sets li')).toHaveCount(1);

	for (const finishedBefore of [0, 1]) {
		await expect(page.getByText(`So far: ${finishedBefore}.`)).toBeVisible();
		await page.getByRole('link', { name: 'Start Training Session' }).click();
		await page.getByRole('button', { name: 'Start Training Session' }).click();
		await page.getByRole('button', { name: /^Done/ }).click();
		await expect(page.getByText('1 / 1 sets complete')).toBeVisible();
		await page.getByRole('button', { name: 'Finish Training Session' }).click();
		await page.getByRole('button', { name: 'Finish now' }).click();
		await page.getByRole('link', { name: '← Workout details' }).click();
		await page.getByRole('button', { name: 'Repeat workout' }).click();
		await expect(page.getByText('Set Result: —')).toBeVisible();
	}

	await expect(page.getByText('All target reps completed twice at 100 kg.')).toBeVisible();
	await expect(page.getByText('Set Target: 8 reps · 100 kg')).toBeVisible();
	await page.getByRole('button', { name: 'Use for 1 set' }).click();
	await expect(page.getByText('Set Target: 8 reps · 102.5 kg')).toBeVisible();
	await expect(page.getByText('Already your target')).toBeVisible();

	// "Train again" skips the plan, so the next suggestion waits at the set itself.
	const train = async (done: string) => {
		await page.getByRole('button', { name: done }).click();
		await expect(page.getByText('1 / 1 sets complete')).toBeVisible();
		await page.getByRole('button', { name: 'Finish Training Session' }).click();
		await page.getByRole('button', { name: 'Finish now' }).click();
		await expect(page.getByText('Session locked.')).toBeVisible();
		await page.goto('/');
		await page.getByRole('button', { name: /^Train again/ }).click();
	};
	await page.getByRole('link', { name: 'Start Training Session' }).click();
	await page.getByRole('button', { name: 'Start Training Session' }).click();
	const suggested = page.getByRole('button', { name: /^Use suggested/ });
	await expect(page.getByRole('button', { name: 'Done · 8 × 102.5 kg' })).toBeVisible();
	await expect(suggested).toHaveCount(0);
	await train('Done · 8 × 102.5 kg');
	await train('Done · 8 × 102.5 kg');

	await expect(page.getByText('All target reps completed twice at 102.5 kg.')).toBeVisible();
	// Accepting also replaces what was typed for this set.
	await page.getByRole('button', { name: '1 rep less' }).click();
	await page.getByRole('button', { name: 'Use suggested 8 × 105 kg' }).click();
	await expect(page.getByRole('button', { name: 'Done · 8 × 105 kg' })).toBeVisible();
	await expect(suggested).toHaveCount(0);
	// The next copy starts from the accepted target.
	await train('Done · 8 × 105 kg');
	await expect(page.getByRole('button', { name: 'Done · 8 × 105 kg' })).toBeVisible();
});
