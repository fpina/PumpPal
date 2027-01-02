import { randomUUID } from 'node:crypto';
import { expect, test as base, type Locator, type Page } from '@playwright/test';
import { deleteAthletesByEmail } from '../tests/harness/database';
import { databaseUrlFor } from '../tests/harness/environment';

interface RegisterAthleteOptions {
	name?: string;
	emailPrefix?: string;
	password?: string;
	/** What the fields are called, when the page is not in English. */
	labels?: typeof englishLabels;
}

const englishLabels = {
	name: 'Name',
	email: 'Email address',
	password: 'Password',
	confirm: 'Confirm password',
	submit: 'Create account'
};

export interface AthleteCredentials {
	name: string;
	email: string;
	password: string;
}

class BrowserAthleteHarness {
	readonly #emails: string[] = [];

	constructor(private readonly page: Page) {}

	async register(options: RegisterAthleteOptions = {}) {
		const credentials = {
			name: options.name ?? 'Test Athlete',
			email: `${options.emailPrefix ?? 'athlete'}-${randomUUID()}@example.com`,
			password: options.password ?? 'correct-horse-42'
		};
		this.#emails.push(credentials.email);

		const labels = options.labels ?? englishLabels;
		await this.page.goto('/auth/register');
		await this.page.getByLabel(labels.name).fill(credentials.name);
		await this.page.getByLabel(labels.email).fill(credentials.email);
		await this.page.getByLabel(labels.password, { exact: true }).fill(credentials.password);
		await this.page.getByLabel(labels.confirm).fill(credentials.password);
		await this.page.getByRole('button', { name: labels.submit }).click();
		await this.page.waitForLoadState('networkidle');
		if (new URL(this.page.url()).pathname !== '/') await this.login(credentials);
		await expect(this.page).toHaveURL('/');
		return credentials;
	}

	async login(credentials: AthleteCredentials) {
		await this.page.goto('/auth');
		await this.page.getByLabel('Email address').fill(credentials.email);
		await this.page.getByLabel('Password').fill(credentials.password);
		await this.page.getByRole('button', { name: 'Sign in' }).click();
		await expect(this.page).toHaveURL('/');
	}

	async cleanup() {
		await deleteAthletesByEmail(databaseUrlFor('e2e'), this.#emails);
	}
}

export const test = base.extend<{ athlete: BrowserAthleteHarness }>({
	athlete: async ({ page }, use) => {
		const athlete = new BrowserAthleteHarness(page);
		await use(athlete);
		await athlete.cleanup();
	}
});

export { expect };

/** Starts a workout for today and leaves the page ready for its first exercise. */
export async function newWorkout(page: Page, details: { name?: string; notes?: string } = {}) {
	await page.getByRole('button', { name: /^New/ }).click();
	await expect(page).toHaveURL(/\/workouts\/\d+$/);
	if (!details.name && !details.notes) return;
	await page.getByText('Name, date & notes').click();
	if (details.name) await page.getByLabel('Workout name').fill(details.name);
	if (details.notes) await page.getByLabel('Notes', { exact: true }).fill(details.notes);
	await page.getByRole('button', { name: 'Save workout' }).click();
	await expect(page.getByRole('status')).toHaveText('Workout updated.');
	await page.getByText('Name, date & notes').click();
}

/** Adds an exercise that the Athlete finds in the Exercise Catalog. */
export async function addExercise(page: Page, name: string) {
	const count = await page.locator('article h3').count();
	await page.getByLabel('Find or create an exercise').fill(name);
	await page.getByRole('button', { name: `Add ${name}`, exact: true }).click();
	await expect(page.locator('article h3')).toHaveCount(count + 1);
}

/** Adds equal sets to the exercise in `scope`, or to the only one on the page. */
export async function addSets(
	scope: Page | Locator,
	{ sets = 1, ...values }: { sets?: number; reps: number; weight?: number; rest?: number }
) {
	const form = scope.locator('form[action="?/addSet"]');
	const listed = scope.locator('.sets li');
	const count = await listed.count();
	await form.getByLabel('Sets').fill(String(sets));
	await form.getByLabel('Reps').fill(String(values.reps));
	if (values.weight !== undefined) await form.getByLabel('Weight').fill(String(values.weight));
	if (values.rest !== undefined) await form.getByLabel('Rest').fill(String(values.rest));
	await form.getByRole('button').click();
	await expect(listed).toHaveCount(count + sets);
}

/** Adds an exercise that is not in the Exercise Catalog yet. */
export async function createExercise(page: Page, name: string, muscleGroup?: string) {
	const count = await page.locator('article h3').count();
	await page.getByLabel('Find or create an exercise').fill(name);
	if (muscleGroup) await page.getByLabel(/^Muscle group —/).fill(muscleGroup);
	await page.getByRole('button', { name: `Create “${name}”` }).click();
	await expect(page.locator('article h3')).toHaveCount(count + 1);
}
