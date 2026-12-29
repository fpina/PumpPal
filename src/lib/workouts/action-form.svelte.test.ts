import { fireEvent, render, screen } from '@testing-library/svelte';
import { createRawSnippet, flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ActionForm from './ActionForm.svelte';
import { keepScreenAwake } from './keep-awake.svelte';

// Applying an answer needs a running application.
vi.mock('$app/forms', async (original) => ({
	...(await original<typeof import('$app/forms')>()),
	applyAction: async () => {}
}));

const request = vi.fn<typeof fetch>();

beforeEach(() => vi.stubGlobal('fetch', request.mockReset()));
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

function show() {
	render(ActionForm, {
		action: '?/record',
		children: createRawSnippet(() => ({
			render: () => '<div><input aria-label="Reps" name="reps" /><button>Record</button></div>'
		}))
	});
	return {
		reps: screen.getByLabelText('Reps'),
		record: () => fireEvent.click(screen.getByRole('button', { name: 'Record' }))
	};
}

describe('a submission', () => {
	it('keeps the page and what was typed when the connection drops, and can be retried', async () => {
		const { reps, record } = show();
		await fireEvent.input(reps, { target: { value: '9' } });
		request.mockRejectedValueOnce(new TypeError('Failed to fetch'));
		await record();
		expect(await screen.findByRole('alert')).toHaveTextContent('could not be reached');
		expect(reps).toHaveValue('9');

		request.mockResolvedValueOnce(Response.json({ type: 'failure', status: 400 }));
		await record();
		await vi.waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('did not work'));
		expect(request).toHaveBeenCalledTimes(2);
	});

	it('is sent once however often the button is tapped', async () => {
		request.mockReturnValue(new Promise(() => {}));
		const { record } = show();
		await record();
		await record();
		await vi.waitFor(() => expect(request).toHaveBeenCalled());
		expect(request).toHaveBeenCalledTimes(1);
	});

	it('gives up on a connection that never answers', async () => {
		vi.useFakeTimers();
		request.mockReturnValue(new Promise(() => {}));
		const { record } = show();
		await record();
		await vi.advanceTimersByTimeAsync(15_000);
		expect(screen.getByRole('alert')).toHaveTextContent('could not be reached');
		expect(request.mock.calls[0][1]?.signal?.aborted).toBe(true);

		await record();
		await vi.advanceTimersByTimeAsync(0);
		expect(request).toHaveBeenCalledTimes(2);
	});
});

it('holds the screen awake only while it is wanted, and again after the page was hidden', async () => {
	const release = vi.fn(async () => {});
	const acquire = vi.fn(async () => ({ release }));
	vi.stubGlobal('navigator', Object.assign(navigator, { wakeLock: { request: acquire } }));
	let wanted = $state(false);
	const dispose = $effect.root(() => keepScreenAwake(() => wanted));
	flushSync();
	expect(acquire).not.toHaveBeenCalled();

	wanted = true;
	flushSync();
	await vi.waitFor(() => expect(acquire).toHaveBeenCalledTimes(1));
	document.dispatchEvent(new Event('visibilitychange'));
	await vi.waitFor(() => expect(acquire).toHaveBeenCalledTimes(2));

	wanted = false;
	flushSync();
	expect(release).toHaveBeenCalled();
	document.dispatchEvent(new Event('visibilitychange'));
	expect(acquire).toHaveBeenCalledTimes(2);
	dispose();
});
