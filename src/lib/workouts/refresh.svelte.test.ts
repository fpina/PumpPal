import { fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { freshness, pageChanged, refreshPage } from './refresh.svelte';
import StaleNotice from './StaleNotice.svelte';

const NOTICE = 'This page could not refresh, so it may be out of date.';
const DATA_URL = '/__data.json?x-sveltekit-invalidated=01';

// Loads page data the way SvelteKit does, without the application around it.
vi.mock('$app/navigation', () => ({
	afterNavigate: () => {},
	invalidateAll: async () => {
		const response = await window.fetch(new URL(DATA_URL, location.href).href, {});
		if (!response.ok) throw new Error('SvelteKit would leave the page.');
		await response.json();
	}
}));

// The wrapper keeps the first `fetch` it finds, so this one has to be there before.
const request = vi.hoisted(() => {
	const request = vi.fn<typeof fetch>();
	window.fetch = request;
	return request;
});

beforeEach(() => {
	request.mockReset();
	pageChanged();
});
afterEach(() => vi.useRealTimers());

const brokenBody = () =>
	new Response(new ReadableStream({ start: (stream) => stream.error(new Error('Lost.')) }));

it.each([
	['the connection is gone', () => Promise.reject(new TypeError('Failed to fetch'))],
	['the connection drops halfway', async () => brokenBody()],
	['the server is unavailable', async () => new Response('', { status: 502 })]
])('stays on the page and says so when %s', async (_, answer) => {
	request.mockImplementationOnce(answer);
	await refreshPage(NOTICE);
	expect(freshness.notice).toBe(NOTICE);

	request.mockResolvedValueOnce(Response.json({}));
	await refreshPage(NOTICE);
	expect(freshness.notice).toBe('');
});

it('gives up on an answer that never comes', async () => {
	vi.useFakeTimers();
	request.mockImplementationOnce(
		(_, init) =>
			new Promise((_resolve, reject) =>
				init?.signal?.addEventListener('abort', () => reject(new Error('Aborted.')))
			)
	);
	const refreshed = refreshPage(NOTICE);
	await vi.advanceTimersByTimeAsync(15_000);
	await refreshed;
	expect(freshness.notice).toBe(NOTICE);
});

it('says nothing about a page the Athlete has left', async () => {
	let drop = () => {};
	request.mockReturnValueOnce(new Promise((_, reject) => (drop = () => reject(new Error()))));
	const refreshed = refreshPage(NOTICE);
	pageChanged();
	drop();
	await refreshed;
	expect(freshness.notice).toBe('');
});

it('leaves every other request alone', async () => {
	request.mockRejectedValueOnce(new TypeError('Failed to fetch'));
	await expect(window.fetch('/progress/__data.json')).rejects.toThrow('Failed to fetch');
});

it.each([
	['on request', () => fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))],
	['when the connection is back', () => fireEvent(window, new Event('online'))]
])('refreshes %s', async (_, act) => {
	render(StaleNotice);
	request.mockRejectedValueOnce(new TypeError('Failed to fetch'));
	await refreshPage(NOTICE);
	expect(await screen.findByText(NOTICE)).toBeVisible();

	request.mockResolvedValueOnce(Response.json({}));
	await act();
	await vi.waitFor(() => expect(screen.queryByText(NOTICE)).not.toBeInTheDocument());
});
