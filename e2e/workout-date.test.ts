import { createExercise, expect, newWorkout, test } from './fixtures';

test.use({ timezoneId: 'Pacific/Kiritimati' });

test('an Athlete can create, edit, and repeat an exact Workout Date in UTC+14', async ({
	page,
	athlete
}) => {
	const suffix = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
	await athlete.register({
		name: 'Workout Date Athlete',
		emailPrefix: `workout-date-${suffix}`
	});

	// The server's day is hours or a whole day behind this Athlete's.
	const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Pacific/Kiritimati' });
	const before = date.format();
	await newWorkout(page);
	const today = await page.getByLabel('Workout Date').inputValue();
	expect([before, date.format()]).toContain(today);
	const weekday = new Intl.DateTimeFormat('en', { timeZone: 'UTC', weekday: 'long' });
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(
		`${weekday.format(new Date(today))} workout`
	);

	await page.reload({ waitUntil: 'networkidle' });
	await page.getByText('Name, date & notes').click();
	await page.getByLabel('Workout Date').fill('2206-11-01');
	await page.getByRole('button', { name: 'Save workout' }).click();
	await expect(page.getByText('Enter a year from 1900 to 2099.')).toBeVisible();
	await expect(page.getByLabel('Workout Date')).toHaveValue('2206-11-01');
	await page.getByLabel('Workout Date').fill('2026-11-01');
	await page.getByRole('button', { name: 'Save workout' }).click();
	await expect(page.getByLabel('Workout Date')).toHaveValue('2026-11-01');
	await expect(page.getByText('November 1, 2026')).toBeVisible();

	await createExercise(page, `Squat ${suffix}`);
	await page.getByLabel('Reps').fill('5');
	await page.getByRole('button', { name: 'Add set' }).click();
	await page.getByLabel('Repeat on').fill('2027-01-02');
	await page.getByRole('button', { name: 'Repeat workout' }).click();
	await expect(page.getByLabel('Workout Date')).toHaveValue('2027-01-02');
	await expect(page.getByText('January 2, 2027')).toBeVisible();

	await page.getByRole('button', { name: 'Start training' }).click();
	await expect(page.locator('.session-clock')).toHaveAttribute(
		'aria-label',
		/Workout duration 00:[01]\d/
	);

	await page.reload();
	await expect(page.locator('.session-clock')).toHaveAttribute(
		'aria-label',
		/Workout duration 00:[01]\d/
	);
});
