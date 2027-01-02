<script lang="ts">
	import { useI18n } from '$lib/i18n';
	import type { Snippet } from 'svelte';

	const { t } = useI18n();

	interface Props {
		title: string;
		/** Use for a question that must be answered before going on. */
		alert?: boolean;
		children: Snippet<[close: () => void]>;
	}

	let { title, alert = false, children }: Props = $props();
	const titleId = $props.id();
	let element: HTMLDialogElement;
	let isOpen = $state(false);

	export function open() {
		// Rendered on opening, so the content never shows edits abandoned earlier.
		isOpen = true;
		element.showModal();
	}

	const close = () => element.close();
</script>

<!-- A modal <dialog> traps focus, closes with Escape, and returns focus to what opened it. -->
<dialog
	bind:this={element}
	role={alert ? 'alertdialog' : undefined}
	aria-labelledby={titleId}
	onclose={() => (isOpen = false)}
	onclick={(event) => {
		if (event.target === element && !alert) close();
	}}
>
	{#if isOpen}
		<div class="content">
			<div class="heading">
				<h2 id={titleId}>{title}</h2>
				{#if !alert}
					<button type="button" class="close" aria-label={t('Close')} onclick={close}>×</button>
				{/if}
			</div>
			{@render children(close)}
		</div>
	{/if}
</dialog>

<style>
	dialog {
		width: min(100% - 2rem, 36rem);
		max-height: calc(100dvh - 2rem);
		margin: auto;
		overflow-y: auto;
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 1.2rem;
		background: #101b16;
		color: var(--ink);
		padding: 0;
		text-align: left;
	}
	dialog::backdrop {
		background: rgba(0, 0, 0, 0.7);
		backdrop-filter: blur(4px);
	}
	.content {
		padding: 1.4rem;
	}
	.heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		margin-bottom: 1rem;
	}
	h2 {
		margin: 0;
		font-size: 1.2rem;
		font-weight: 900;
	}
	.close {
		width: 2.75rem;
		height: 2.75rem;
		border-radius: 0.8rem;
		color: #becbc4;
		font-size: 1.5rem;
		line-height: 1;
	}
	.close:hover {
		color: var(--lime);
	}
</style>
