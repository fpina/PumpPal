import { createExercise, expect, newWorkout, test } from './fixtures';

test('a Custom Exercise is visible only to its owning Athlete', async ({ page, athlete }) => {
	const suffix = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
	const customExercise = `Private press ${suffix}`;

	await athlete.register({ name: 'Catalog Athlete', emailPrefix: `catalog-${suffix}-owner` });
	await newWorkout(page);
	await createExercise(page, customExercise);
	await expect(page.getByRole('heading', { name: customExercise })).toBeVisible();
	const addCustom = page.getByRole('button', { name: `Add ${customExercise}`, exact: true });
	const ownerExerciseId = await addCustom.getAttribute('value');
	expect(ownerExerciseId).not.toBeNull();

	await page.getByRole('button', { name: 'Sign out' }).click();
	await athlete.register({ name: 'Catalog Athlete', emailPrefix: `catalog-${suffix}-other` });
	await newWorkout(page);
	await page.getByLabel('Find or create an exercise').fill(customExercise);
	await expect(page.getByText('No exercise matches')).toBeVisible();
	await expect(addCustom).toHaveCount(0);
	const unauthorizedAdd = await page.request.post(`${page.url()}?/addExercise`, {
		headers: {
			accept: 'application/json',
			origin: 'http://localhost:4173',
			'x-sveltekit-action': 'true'
		},
		form: { exerciseId: ownerExerciseId!, knownExerciseCount: '0', order: '1', notes: '' }
	});
	expect(await unauthorizedAdd.json()).toMatchObject({ type: 'failure', status: 404 });
	await page.reload();
	await expect(page.getByRole('heading', { name: customExercise })).toHaveCount(0);

	await createExercise(page, customExercise);
	await expect(page.getByRole('heading', { name: customExercise })).toBeVisible();

	const normalizedCollision = `  ${customExercise.toUpperCase().replaceAll(' ', '   ')}  `;
	await page.getByLabel('Find or create an exercise').fill(normalizedCollision);
	await expect(addCustom).toBeVisible();
	await expect(page.getByRole('button', { name: /^Create/ })).toHaveCount(0);

	const sourceUrl = page.url();
	await page.getByRole('button', { name: 'Repeat workout' }).click();
	await expect(page).not.toHaveURL(sourceUrl);
	await expect(page.getByRole('heading', { name: customExercise })).toBeVisible();
});

test('common exercises are a search and a tap away', async ({ page, athlete }) => {
	await athlete.register({ name: 'New Athlete', emailPrefix: `common-${Date.now()}` });
	await newWorkout(page);
	const listed = page.getByRole('list', { name: 'Exercises' }).getByRole('listitem');
	await expect(listed).toHaveCount(8);
	await expect(listed.first()).toContainText('Bench press');

	await page.getByRole('button', { name: 'Arms', exact: true }).click();
	await expect(page.getByRole('button', { name: 'Add Biceps curl' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Add Bench press' })).toHaveCount(0);
	await page.getByRole('button', { name: 'Arms', exact: true }).click();

	await page.getByLabel('Find or create an exercise').fill('pullups');
	await expect(listed).toHaveCount(1);
	await page.getByRole('button', { name: 'Add Pull-up' }).click();
	await expect(page.getByRole('article', { name: 'Pull-up' })).toBeFocused();
	await expect(page.getByLabel('Find or create an exercise')).toHaveValue('');
	await expect(listed.first()).toContainText('Pull-up');
});
