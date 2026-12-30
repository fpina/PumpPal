import { expect, test } from './fixtures';

test('an Athlete sees Previous Performance beside every set and how a result compares', async ({
	page,
	athlete
}) => {
	test.setTimeout(60_000);
	await athlete.register({ name: 'Previous Performance Athlete', emailPrefix: 'previous' });

	await page.getByRole('link', { name: /New workout/i }).click();
	await page.getByLabel('Workout name').fill('Squat day');
	await page.getByRole('button', { name: /Save & build workout/i }).click();
	await page.getByLabel('Exercise name').fill('Back squat');
	await page.getByLabel('Muscle group').fill('Legs');
	await page.getByRole('button', { name: 'Create & add' }).click();
	const addSetForm = page
		.locator('form')
		.filter({ has: page.getByRole('button', { name: 'Add set' }) });
	for (const setNumber of [1, 2]) {
		await addSetForm.getByLabel('Reps').fill('8');
		await addSetForm.getByLabel('Weight').fill('100');
		await addSetForm.getByRole('button', { name: 'Add set' }).click();
		await expect(page.locator('.sets li')).toHaveCount(setNumber);
	}

	const firstSet = page.locator('.live-set').first();
	const secondSet = page.locator('.live-set').nth(1);
	const startTraining = async () => {
		await page.getByRole('link', { name: 'Start Training Session' }).click();
		await page.getByRole('button', { name: 'Start Training Session' }).click();
	};

	await startTraining();
	await expect(page.getByText('First time. Today sets your baseline.')).toBeVisible();
	await expect(firstSet.getByText('No result')).toBeVisible();
	await firstSet.getByRole('button', { name: 'Activate Set Target' }).click();
	await firstSet.getByRole('button', { name: 'Record Set Result' }).click();
	await expect(firstSet.getByText('Set Result')).toBeVisible();
	await expect(page.getByText(/New best/)).toHaveCount(0);
	await page.getByRole('button', { name: 'Finish Training Session' }).click();
	await page.getByRole('button', { name: 'Finish now' }).click();
	await page.getByRole('link', { name: '← Workout details' }).click();

	await page.getByRole('button', { name: 'Repeat workout' }).click();
	await expect(page.getByText('Set Result: —')).toHaveCount(2);
	await startTraining();
	await expect(page.getByText(/^Last trained /)).toBeVisible();
	await expect(firstSet.locator('.last-time')).toContainText('8 × 100 kg');
	await expect(secondSet.locator('.last-time')).toContainText('No result');

	await firstSet.getByRole('button', { name: 'Activate Set Target' }).click();
	await firstSet.getByLabel('Load').fill('102.5');
	await firstSet.getByRole('button', { name: 'Record Set Result' }).click();
	await expect(firstSet.getByText('Up 2.5 kg')).toBeVisible();
	await expect(firstSet.getByText('New best load')).toBeVisible();
});
