import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const PAGE_DATA = '**/__data.json*';

/** The server does the work, but its answer never arrives. */
async function loseNextAnswer(page: Page, action: string) {
	await page.route(
		(url) => url.search === `?/${action}`,
		async (route) => {
			await route.fetch({ maxRedirects: 0 });
			await route.abort('connectionreset');
		},
		{ times: 1 }
	);
}

test('a weak connection never loses the page, a set, or adds one twice', async ({
	page,
	athlete
}) => {
	test.setTimeout(60_000);
	page.setDefaultTimeout(10_000);
	const suffix = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
	await athlete.register({ name: 'Weak Signal Athlete', emailPrefix: `weak-${suffix}` });

	await test.step('creating a workout again after a lost answer opens the first one', async () => {
		await page.getByRole('link', { name: /New workout/i }).click();
		await page.getByLabel('Workout name').fill('Basement gym');
		await loseNextAnswer(page, 'create');
		await page.getByRole('button', { name: /Save & build workout/i }).click();
		await expect(page.getByRole('alert')).toContainText('could not be reached');
		await page.getByRole('button', { name: /Save & build workout/i }).click();
		await expect(page).toHaveURL(/\/workouts\/\d+$/);
		const workoutUrl = page.url();
		await page.goto('/');
		await expect(page.getByRole('link', { name: /Basement gym/ })).toHaveCount(1);
		await page.goto(workoutUrl);
	});

	const exercises = page.locator('article h3');
	const sets = page.locator('.sets li');
	const addSet = page.getByRole('button', { name: 'Add set' });
	await test.step('adding a set again after a lost answer adds it once', async () => {
		await page.waitForLoadState('networkidle');
		await page.getByLabel('Exercise name').fill(`Basement squat ${suffix}`);
		await page.getByRole('button', { name: 'Create & add' }).click();
		await expect(exercises).toHaveCount(1);
		await page.getByLabel('Reps').fill('8');
		await page.getByLabel('Weight').fill('100');
		await loseNextAnswer(page, 'addSet');
		await addSet.click();
		await expect(page.getByRole('alert')).toContainText('could not be reached');
		await addSet.click();
		await expect(sets).toHaveCount(1);
		await addSet.click();
		await expect(sets).toHaveCount(2);

		await page.getByLabel('Reps').fill('5');
		await loseNextAnswer(page, 'addSet');
		await addSet.click();
		await expect(page.getByRole('alert')).toContainText('could not be reached');
		await page.getByLabel('Reps').fill('6');
		await addSet.click();
		await expect(sets).toHaveCount(3);
		await expect(page.getByRole('alert')).toContainText('The sets have changed');
		await expect(sets.nth(2)).toContainText('5 reps');
	});

	await test.step('adding from the catalog again after a lost answer adds it once', async () => {
		await page.getByLabel('Choose exercise').selectOption({ index: 1 });
		await page.getByLabel('Notes — optional').fill('Finisher');
		await loseNextAnswer(page, 'addExercise');
		await page.getByRole('button', { name: 'Add from Catalog' }).click();
		await expect(page.getByText('could not be reached')).toBeVisible();
		await page.getByRole('button', { name: 'Add from Catalog' }).click();
		await expect(page.getByRole('status')).toHaveText('Exercise added.');
		await expect(exercises).toHaveCount(2);
	});

	await page.getByRole('link', { name: 'Start Training Session' }).click();
	await page.getByRole('button', { name: 'Start Training Session' }).click();
	const liveUrl = page.url();
	const liveSet = page.locator('.live-set');
	const record = page.getByRole('button', { name: 'Record Set Result' });
	const notice = page.getByText('Your change is saved.');
	const busy = page.locator('form[aria-busy="true"]');

	await test.step('the page stays when the signal drops right after a set is saved', async () => {
		await liveSet.first().getByRole('button', { name: 'Activate Set Target' }).click();
		await expect(record).toBeVisible();
		await page.route(PAGE_DATA, (route) => route.abort('internetdisconnected'));
		await record.click();
		await expect(notice).toBeVisible();
		await expect(page).toHaveURL(liveUrl);
		// Recording it once more is harmless.
		await expect(busy).toHaveCount(0);
		await record.click();
		await expect(busy).toHaveCount(0);
		await expect(notice).toBeVisible();
		await page.unroute(PAGE_DATA);
		await page.getByRole('button', { name: 'Refresh' }).click();
		await expect(page.getByText('1 / 3 sets complete')).toBeVisible();
		await expect(notice).toHaveCount(0);
	});

	await test.step('a refresh that never answers ends in the same notice', async () => {
		await page.clock.install();
		await page.reload({ waitUntil: 'networkidle' });
		await page.route(PAGE_DATA, () => {});
		const refresh = page.waitForRequest(PAGE_DATA);
		await liveSet.nth(1).getByRole('button', { name: 'Activate Set Target' }).click();
		await refresh;
		await expect(busy).toHaveCount(1);
		await page.clock.runFor(15_000);
		await expect(notice).toBeVisible();
		await expect(busy).toHaveCount(0);
		await page.unroute(PAGE_DATA);
		await page.evaluate(() => window.dispatchEvent(new Event('online')));
		await expect(record).toBeVisible();
		await expect(notice).toHaveCount(0);
	});

	await test.step('another tab that is behind says at the set why nothing changed', async () => {
		const staleTab = await page.context().newPage();
		await staleTab.goto(liveUrl, { waitUntil: 'networkidle' });
		await record.click();
		await expect(page.getByText('2 / 3 sets complete')).toBeVisible();
		await staleTab.getByLabel('Reps').fill('3');
		await staleTab.getByRole('button', { name: 'Record Set Result' }).click();
		const staleSet = staleTab.locator('.live-set').nth(1);
		await expect(staleSet.getByRole('alert')).toContainText('already has a Set Result');
		await expect(staleTab.getByRole('alert')).toHaveCount(1);
		await expect(staleSet).toContainText('8 × 100 kg');
	});

	await test.step('a next page that never loads can be asked for again', async () => {
		await page.goto('/workouts/new', { waitUntil: 'networkidle' });
		await page.getByLabel('Workout name').fill('Stairwell gym');
		let requests = 0;
		await page.route(PAGE_DATA, (route) => (++requests === 1 ? undefined : route.continue()));
		const nextPage = page.waitForRequest(PAGE_DATA);
		await page.getByRole('button', { name: /Save & build workout/i }).click();
		await nextPage;
		await page.clock.runFor(15_000);
		await expect(page.getByRole('alert')).toContainText('This is saved');
		await page.getByRole('button', { name: /Save & build workout/i }).click();
		await expect(page).toHaveURL(/\/workouts\/\d+$/);
		await page.goto('/');
		await expect(page.getByRole('link', { name: /Stairwell gym/ })).toHaveCount(1);
	});
});
