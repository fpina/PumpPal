import { expect, test } from './fixtures';

test('an Athlete gets a suggested target after two good sessions and accepts it', async ({
	page,
	athlete
}) => {
	test.setTimeout(60_000);
	await athlete.register({ name: 'Suggestion Athlete', emailPrefix: 'suggestion' });

	await page.getByRole('link', { name: /New workout/i }).click();
	await page.getByRole('button', { name: /Save & build workout/i }).click();
	await page.getByLabel('Exercise name').fill('Back squat');
	await page.getByRole('button', { name: 'Create & add' }).click();
	await expect(page.getByText(/No suggested target\..*So far: 0\./)).toBeVisible();
	await page.getByLabel('Reps').fill('8');
	await page.getByLabel('Weight').fill('100');
	await page.getByRole('button', { name: 'Add set' }).click();
	await expect(page.locator('tbody tr')).toHaveCount(1);

	for (const finishedBefore of [0, 1]) {
		await expect(page.getByText(`So far: ${finishedBefore}.`)).toBeVisible();
		await page.getByRole('link', { name: 'Start Training Session' }).click();
		await page.getByRole('button', { name: 'Start Training Session' }).click();
		await page.getByRole('button', { name: 'Activate Set Target' }).click();
		await page.getByRole('button', { name: 'Record Set Result' }).click();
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
});
