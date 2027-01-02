<script lang="ts">
	import { useI18n } from '$lib/i18n';
	import type { Snippet } from 'svelte';
	import ActionForm from './ActionForm.svelte';
	import Dialog from './Dialog.svelte';

	const { t } = useI18n();

	interface Props {
		action: string;
		fields?: Record<string, string | number>;
		question: string;
		consequence: string;
		confirmLabel: string;
		class?: string;
		children: Snippet;
	}

	let {
		action,
		fields,
		question,
		consequence,
		confirmLabel,
		class: buttonClass,
		children: buttonLabel
	}: Props = $props();

	let form: ActionForm;
	let dialog: Dialog;
	let confirmed = false;

	function confirm(close: () => void) {
		confirmed = true;
		close();
		form.submit();
	}
</script>

<ActionForm
	{action}
	{fields}
	bind:this={form}
	before={(cancel) => {
		if (!confirmed) {
			cancel();
			dialog.open();
		}
		confirmed = false;
	}}
>
	<button type="submit" class={buttonClass}>{@render buttonLabel()}</button>
</ActionForm>

<Dialog bind:this={dialog} title={question} alert>
	{#snippet children(close)}
		<p class="consequence">{consequence}</p>
		<div class="answers">
			<button type="button" class="button-ghost" onclick={close}>{t('Cancel')}</button>
			<button type="button" class="confirm" onclick={() => confirm(close)}>{confirmLabel}</button>
		</div>
	{/snippet}
</Dialog>

<style>
	.consequence {
		margin: 0 0 1.4rem;
		color: #a9b9b1;
		font-size: 0.95rem;
		line-height: 1.55;
	}
	.answers {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.75rem;
	}
	.answers button {
		min-height: 3.2rem;
	}
	.confirm {
		border: 1px solid rgba(255, 122, 69, 0.45);
		border-radius: 0.8rem;
		background: #3a1c11;
		color: #ffb08e;
		font-size: 0.85rem;
		font-weight: 850;
	}
	.confirm:hover {
		background: #4b2416;
	}
</style>
