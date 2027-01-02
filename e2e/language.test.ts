import { addExercise, expect, newWorkout, test } from './fixtures';

test.describe('with a Portuguese browser', () => {
	test.use({ locale: 'pt-PT', viewport: { width: 320, height: 720 } });

	test('an Athlete trains in Portuguese', async ({ page, athlete }) => {
		const fits = () =>
			expect
				.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth))
				.toBeLessThanOrEqual(0);

		await page.goto('/auth');
		await expect(page.locator('html')).toHaveAttribute('lang', 'pt');
		await page.getByLabel('Endereço de email').fill('ninguem@example.com');
		await page.getByLabel('Palavra-passe').fill('errada-errada');
		await page.getByRole('button', { name: 'Iniciar sessão' }).click();
		await expect(page.getByText('O email ou a palavra-passe estão errados.')).toBeVisible();
		await fits();

		await athlete.register({
			labels: {
				name: 'Nome',
				email: 'Endereço de email',
				password: 'Palavra-passe',
				confirm: 'Confirma a palavra-passe',
				submit: 'Criar conta'
			}
		});
		await expect(page.getByRole('heading', { level: 1 })).toContainText('Feito de');
		await fits();

		await page.getByRole('button', { name: 'Começar a treinar' }).click();
		await expect(page.getByRole('heading', { level: 1 })).toContainText(/Treino de /);
		const search = page.getByLabel('Procura ou cria um exercício');
		await search.fill('triceps polia');
		await expect(
			page.getByRole('button', { name: 'Adicionar Extensão de tríceps na polia' })
		).toBeVisible();
		await search.fill('bench press');
		await page.getByRole('button', { name: 'Adicionar Supino', exact: true }).click();
		await expect(page.getByRole('heading', { name: 'Supino' })).toBeVisible();

		await page.getByLabel('Séries', { exact: true }).fill('2');
		await page.getByLabel('Reps').fill('8');
		await page.getByLabel('Peso', { exact: true }).fill('62.5');
		await page.getByRole('button', { name: 'Adicionar séries' }).click();
		await expect(page.getByText('8 × 62,5 kg')).toHaveCount(2);
		await fits();

		await page.getByRole('button', { name: 'Começar a treinar' }).click();
		await expect(page).toHaveURL(/live$/);
		await page.getByRole('button', { name: 'Mais 2,5 kg' }).click();
		await page.getByRole('button', { name: 'Feita · 8 × 65 kg' }).click();
		await expect(page.getByText('1 / 2 séries feitas')).toBeVisible();
		await expect(page.getByText('Objetivo 8 × 62,5 kg', { exact: true })).toBeVisible();
		await fits();

		await page.getByRole('button', { name: 'Terminar treino' }).click();
		await expect(page.getByText(/^1 série ainda não tem resultado/)).toBeVisible();
		await page.getByRole('button', { name: 'Terminar agora' }).click();
		await expect(page.getByText('Treino terminado.')).toBeVisible();
		await fits();

		await page.goto('/progress');
		await expect(page.getByRole('heading', { level: 1 })).toContainText('Vê o trabalho a somar');
		await expect(page.getByLabel('Exercício')).toContainText('Supino');
		await fits();

		await page.goto('/workouts/999999999');
		await expect(page.getByText('Treino não encontrado.')).toBeVisible();
	});
});

test('an Athlete switches the language and keeps it', async ({ page, athlete }) => {
	await athlete.register();
	await newWorkout(page);
	await addExercise(page, 'Bench press');

	await page.goto('/progress?range=all');
	await page.getByRole('button', { name: 'Português' }).click();
	await expect(page).toHaveURL(/\/progress\?range=all$/);
	await expect(page.locator('html')).toHaveAttribute('lang', 'pt');

	await page.goto('/');
	await page.getByRole('link', { name: /Treino de .*Abrir/ }).click();
	await expect(page.getByRole('heading', { name: 'Supino' })).toBeVisible();

	await page.goto('/');
	await page.getByRole('button', { name: 'English' }).click();
	await expect(page.getByRole('heading', { name: 'Recent workouts' })).toBeVisible();
});

test('switching the language never leads to another site', async ({ page, baseURL }) => {
	for (const from of ['https://example.com/', '//example.com/a', '/\\example.com', 'http://[']) {
		const response = await page.request.post('/language', {
			form: { language: 'pt', from },
			headers: { origin: baseURL! },
			maxRedirects: 0
		});
		expect(response.status()).toBe(303);
		expect(response.headers().location).toMatch(/^\/$/);
	}
});
