<script lang="ts">
	import { useI18n } from '$lib/i18n';
	import { afterNavigate } from '$app/navigation';
	import { freshness, pageChanged, refreshPage } from './refresh.svelte';

	const { t } = useI18n();

	let refreshing = $state(false);

	async function refresh() {
		if (refreshing || !freshness.notice) return;
		refreshing = true;
		try {
			await refreshPage(freshness.notice);
		} finally {
			refreshing = false;
		}
	}

	afterNavigate(pageChanged);
</script>

<svelte:window ononline={refresh} />

<!--
@component
Says that the page could not be refreshed. It refreshes on request, and by itself once the
connection is back.
-->
<div class="holder" aria-live="polite">
	{#if freshness.notice}
		<div class="notice">
			<p>{t(freshness.notice)}</p>
			<button type="button" class="button-secondary" onclick={refresh} disabled={refreshing}
				>{t(refreshing ? 'Refreshing…' : 'Refresh')}</button
			>
		</div>
	{/if}
</div>

<style>
	.holder {
		position: fixed;
		right: 0;
		/* Above the finish button of a Training Session. */
		bottom: 5.75rem;
		left: 0;
		z-index: 40;
		padding: 0 max(1rem, calc((100vw - 760px) / 2));
		pointer-events: none;
	}
	.notice {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
		border: 1px solid rgba(255, 122, 69, 0.4);
		border-radius: 0.9rem;
		background: #27150f;
		box-shadow: 0 0.75rem 2rem rgba(0, 0, 0, 0.45);
		padding: 0.75rem 0.75rem 0.75rem 1rem;
		color: #ffad8a;
		pointer-events: auto;
	}
	p {
		margin: 0;
		font-size: 0.85rem;
	}
	button {
		min-height: 2.75rem;
		flex-shrink: 0;
	}
</style>
