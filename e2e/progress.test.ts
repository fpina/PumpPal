import { expect, test } from './fixtures';

test('an Athlete sees training add up and drills into an exercise', async ({ page, athlete }) => {
	test.setTimeout(60_000);
	await athlete.register({ name: 'Progress Athlete', emailPrefix: 'progress' });

	await page.getByRole('link', { name: 'Progress' }).click();
	await expect(page.getByRole('heading', { name: 'Nothing to measure yet' })).toBeVisible();

	await page.getByRole('link', { name: /New workout/i }).click();
	await page.getByRole('button', { name: /Save & build workout/i }).click();
	await page.getByLabel('Exercise name').fill('Back squat');
	await page.getByRole('button', { name: 'Create & add' }).click();
	await page.getByLabel('Reps').fill('10');
	await page.getByLabel('Weight').fill('100');
	await page.getByRole('button', { name: 'Add set' }).click();
	await expect(page.locator('tbody tr')).toHaveCount(1);
	await page.getByRole('link', { name: 'Start Training Session' }).click();
	await page.getByRole('button', { name: 'Start Training Session' }).click();
	await page.getByRole('button', { name: 'Activate Set Target' }).click();
	await page.getByRole('button', { name: 'Record Set Result' }).click();
	await expect(page.getByText('1 / 1 sets complete')).toBeVisible();
	await page.getByRole('button', { name: 'Finish Training Session' }).click();
	await page.getByRole('button', { name: 'Finish now' }).click();
	await expect(page.getByRole('heading', { name: 'Session locked.' })).toBeVisible();

	await page.getByRole('link', { name: 'Progress' }).click();
	const card = (name: string) => page.locator('dl.cards > div').filter({ hasText: name });
	await expect(card('Completed workouts')).toContainText('1');
	await expect(card('Total volume')).toContainText('1,000 kg');
	await expect(page.getByRole('heading', { name: 'Back squat' })).toBeVisible();
	await expect(page.getByText('from 10 × 100 kg')).toBeVisible();

	await page.getByRole('link', { name: 'lb' }).click();
	await expect(card('Total volume')).toContainText('2,205 lb');
	await page.getByRole('link', { name: 'All time' }).click();
	await expect(page).toHaveURL(/range=all-time&unit=lb/);

	const volume = page.getByRole('slider', { name: 'Weekly volume' });
	await volume.focus();
	await expect(volume).toHaveAttribute('aria-valuetext', /in progress: 2,205 lb$/);
});
