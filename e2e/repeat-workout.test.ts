import { createExercise, expect, newWorkout, test } from './fixtures';

test('an athlete can repeat a workout without duplicating submissions', async ({
	page,
	athlete
}) => {
	test.setTimeout(60_000);
	const suffix = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
	const warmupName = `Warm-up press ${suffix}`;
	const exerciseName = `Tempo press ${suffix}`;
	await athlete.register({ name: 'Repeat Workout Athlete', emailPrefix: `repeat-${suffix}` });

	await newWorkout(page, { name: 'Repeatable push day', notes: 'Keep one rep in reserve' });
	const sourceUrl = page.url();

	await createExercise(page, warmupName, 'Chest');
	await expect(page.getByRole('heading', { name: warmupName })).toBeVisible();
	await createExercise(page, exerciseName, 'Chest');
	await expect(page.getByRole('heading', { name: exerciseName })).toBeVisible();
	await page.getByLabel('Choose exercise').selectOption({ label: `${exerciseName} · Chest` });
	await page.getByLabel('Notes — optional').fill('Three-second lowering phase');
	await page.getByRole('button', { name: 'Add from Catalog' }).click();

	const sourceExercise = page.locator('article').nth(2);
	await sourceExercise.getByLabel('Reps').fill('8');
	await sourceExercise.getByLabel('Weight').fill('70');
	await sourceExercise.getByLabel('Rest').fill('90');
	await sourceExercise.getByRole('button', { name: 'Add set' }).click();
	await expect(sourceExercise.getByText('Set Target: 8 reps · 70 kg')).toBeVisible();

	const workoutId = sourceUrl.split('/').at(-1)!;
	const repeatDate = await page.getByLabel('Repeat on').inputValue();
	const actionHeaders = {
		accept: 'application/json',
		origin: 'http://localhost:4173',
		'x-sveltekit-action': 'true'
	};
	await page.getByRole('button', { name: 'Repeat workout' }).click();
	await expect(page).not.toHaveURL(sourceUrl);
	await expect(page.getByRole('heading', { level: 1, name: 'Repeatable push day' })).toBeVisible();
	await expect(page.getByText('Keep one rep in reserve')).toBeVisible();
	await expect(page.getByText('Three-second lowering phase')).toBeVisible();
	await expect(page.locator('article h3')).toHaveText([warmupName, exerciseName, exerciseName]);
	await expect(page.getByText('Planned', { exact: true })).toBeVisible();
	await expect(page.getByText('Set Target: 8 reps · 70 kg')).toBeVisible();
	const repeatedUrl = page.url();

	await page.getByRole('button', { name: 'Start training' }).click();
	const liveSet = page.locator('.live-set').first();
	await liveSet.getByLabel('Reps').fill('9');
	await liveSet.getByLabel('Load').fill('70');
	await liveSet.getByRole('button', { name: /^Done/ }).click();
	await page.getByRole('button', { name: 'Finish Training Session' }).click();
	await page.getByRole('button', { name: 'Finish now' }).click();

	await page.goto(repeatedUrl);
	const repeatedExercise = page.locator('article').nth(2);
	await expect(repeatedExercise.getByText('Complete', { exact: true })).toBeVisible();
	await expect(repeatedExercise.getByText('Set Target: 8 reps · 70 kg')).toBeVisible();
	await expect(repeatedExercise.getByText('Set Result: 9 reps · 70 kg')).toBeVisible();

	await page.goto(sourceUrl);
	const unchangedSourceExercise = page.locator('article').nth(2);
	await expect(unchangedSourceExercise.getByText('Set Target: 8 reps · 70 kg')).toBeVisible();
	await expect(unchangedSourceExercise.getByText('Planned', { exact: true })).toBeVisible();
	await expect(unchangedSourceExercise.getByText('Set Result: —')).toBeVisible();

	await page.goto('/');
	await expect(page.getByRole('link', { name: 'Repeatable push day' })).toHaveCount(2);

	// A workout that was opened and left is offered again instead of piling up.
	await newWorkout(page);
	const blankUrl = page.url();
	await expect(page.getByRole('button', { name: 'Start training' })).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Repeat workout' })).toHaveCount(0);
	await page.goto('/');
	await newWorkout(page);
	await expect(page).toHaveURL(blankUrl);

	await page.getByRole('button', { name: 'Sign out' }).click();
	await athlete.register({
		name: 'Repeat Workout Athlete',
		emailPrefix: `repeat-${suffix}-outsider`
	});
	const unauthorizedRepeat = await page.request.post(`${sourceUrl}?/repeatWorkout`, {
		headers: actionHeaders,
		form: { workoutId, repeatToken: crypto.randomUUID(), date: repeatDate }
	});
	expect(await unauthorizedRepeat.json()).toMatchObject({ type: 'failure', status: 404 });
	await page.goto(sourceUrl);
	await expect(page.getByText('Workout not found.')).toBeVisible();
});

test('an athlete trains the last workout again with one tap', async ({ page, athlete }) => {
	test.setTimeout(60_000);
	const suffix = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
	await athlete.register({ name: 'Train Again Athlete', emailPrefix: `again-${suffix}` });
	const trainAgain = page.getByRole('button', { name: 'Train again: Push day' });

	await newWorkout(page, { name: 'Push day' });
	await createExercise(page, `Bench ${suffix}`);
	await page.getByLabel('Reps').fill('8');
	await page.getByLabel('Weight').fill('60');
	await page.getByRole('button', { name: 'Add set' }).click();
	await expect(page.locator('.sets li')).toHaveCount(1);
	await page.getByRole('button', { name: 'Start training' }).click();
	await page.getByRole('button', { name: 'Done · 8 × 60 kg' }).click();
	await expect(page.getByText('1 / 1 sets complete')).toBeVisible();

	await page.goto('/');
	await expect(page.getByRole('link', { name: /Push day.*Resume/ })).toBeVisible();
	await expect(trainAgain).toHaveCount(0);
	await page.getByRole('link', { name: /Push day.*Resume/ }).click();
	await page.getByRole('button', { name: 'Finish Training Session' }).click();
	await page.getByRole('button', { name: 'Finish now' }).click();
	await expect(page.getByText('Session locked.')).toBeVisible();

	// The server repeats and starts the workout, but its answer never arrives.
	await page.goto('/');
	await page.route(
		(url) => url.search === '?/trainAgain',
		async (route) => {
			await route.fetch({ maxRedirects: 0 });
			await route.abort('connectionreset');
		},
		{ times: 1 }
	);
	await trainAgain.click();
	await expect(page.getByRole('alert')).toContainText('could not be reached');
	await trainAgain.click();
	await expect(page).toHaveURL(/\/workouts\/\d+\/live$/);
	await expect(page.getByText('0 / 1 sets complete')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Done · 8 × 60 kg' })).toBeVisible();

	// Trying again did not make a third workout.
	await page.goto('/');
	await expect(page.getByText('2 workouts', { exact: true })).toBeVisible();
});
