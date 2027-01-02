<script lang="ts" module>
	import type { Text } from '$lib/i18n';

	/** Why the server refused a submission. */
	export interface Rejection {
		message: Text;
		/** What is wrong with each field. */
		errors?: Record<string, Text[] | undefined>;
		/** What was submitted. */
		values?: Record<string, string | undefined>;
	}
</script>

<script lang="ts">
	import { applyAction, enhance } from '$app/forms';
	import { say, useI18n } from '$lib/i18n';
	import type { ActionResult } from '@sveltejs/kit';
	import type { Snippet } from 'svelte';
	import { refreshPage } from './refresh.svelte';

	interface Props {
		action: string;
		/** Hidden fields. */
		fields?: Record<string, string | number>;
		class?: string;
		/** Empties the fields after a success. Leave it off for fields that show stored values. */
		reset?: boolean;
		/** Runs before anything is sent, and may stop it. */
		before?: (cancel: () => void) => void;
		onsuccess?: () => void;
		children: Snippet<[{ pending: boolean; rejection: Rejection | null }]>;
	}

	let {
		action,
		fields = {},
		class: className,
		reset = false,
		before,
		onsuccess,
		children
	}: Props = $props();

	const { t } = useI18n();

	const PATIENCE_MS = 15_000;
	const UNREACHABLE = say('PumpPal could not be reached. Check your connection, then try again.');
	const NOT_LEAVING = say(
		'This is saved, but the next page is not loading. Check your connection, then try again.'
	);

	let form: HTMLFormElement | null;
	let pending = $state(false);
	let error = $state<Text | ''>('');
	/** Stays until the next answer, so fields that show the submitted values keep them. */
	let rejection = $state<Rejection | null>(null);
	const problem = $derived(pending ? '' : error || rejection?.message);

	export function submit() {
		form?.requestSubmit();
	}

	type Update = (options: { reset: false; invalidateAll: false }) => Promise<void>;

	async function settle(result: ActionResult, update: Update) {
		/** Hands the answer to the page, unless the Athlete has left it. */
		const tellPage = () => update({ reset: false, invalidateAll: false });

		// SvelteKit would replace the page with an error page, and with it everything that was typed.
		if (result.type === 'error') {
			error = result.status ? 'Something went wrong. Please try again.' : UNREACHABLE;
			return;
		}
		if (result.type === 'failure') {
			rejection = { message: say('That did not work. Please try again.'), ...result.data };
			// Whatever the page still says is about an earlier submission.
			await applyAction({ type: 'failure', status: result.status });
			if (result.status !== 404 && result.status !== 409) return;
			// The page shows something that is no longer true, often because of another tab or device.
			await refreshPage('This page could not refresh, so it may be out of date.');
			// This form may have gone with it. Then the page has to say why.
			if (!form) await tellPage();
			return;
		}
		rejection = null;
		if (result.type === 'redirect') {
			const slow = setTimeout(() => {
				pending = false;
				error = NOT_LEAVING;
			}, PATIENCE_MS);
			await tellPage();
			clearTimeout(slow);
			return;
		}
		if (reset) form?.reset();
		await refreshPage(
			'Your change is saved. This page could not refresh, so it may be out of date.'
		);
		await tellPage();
		onsuccess?.();
	}
</script>

<!--
@component
The form for every workout command. It sends one submission at a time and says at the form why one
failed. When the connection drops, the page and what was typed stay.
-->
<form
	method="POST"
	{action}
	class={className}
	aria-busy={pending}
	bind:this={form}
	use:enhance={({ cancel, controller }) => {
		if (pending) return cancel();
		let cancelled = false;
		before?.(() => {
			cancelled = true;
			cancel();
		});
		if (cancelled) return;

		pending = true;
		error = '';
		// An aborted request never settles, so this has to report it.
		const timeout = setTimeout(() => {
			controller.abort();
			pending = false;
			error = UNREACHABLE;
		}, PATIENCE_MS);
		return async ({ result, update }) => {
			clearTimeout(timeout);
			try {
				await settle(result, update);
			} finally {
				pending = false;
			}
		};
	}}
>
	{#each Object.entries(fields) as [name, value] (name)}
		<input type="hidden" {name} {value} />
	{/each}
	{@render children({ pending, rejection })}
	{#if problem}<p class="field-error" role="alert">{t(problem)}</p>{/if}
</form>

<style>
	form[aria-busy='true'] :global(button[type='submit']) {
		cursor: progress;
		opacity: 0.6;
	}
	p {
		grid-column: 1 / -1;
	}
</style>
