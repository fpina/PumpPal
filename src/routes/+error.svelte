<script lang="ts">
	import { useI18n, type Text } from '$lib/i18n';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';

	const { t } = useI18n();

	const missing = $derived(page.status === 404);
</script>

<svelte:head
	><title>{t(missing ? 'Not found' : 'Something went wrong')} · PumpPal</title></svelte:head
>

<section class="surface mx-auto max-w-xl px-6 py-14 text-center">
	<h1 class="text-2xl font-black">
		{t(missing ? ((page.error?.message ?? 'Not found') as Text) : 'This page did not load')}
	</h1>
	<p class="mx-auto mt-3 max-w-md text-sm leading-6 text-[#9fb0a7]">
		{#if missing}
			{t('It may have been deleted, or it belongs to another account.')}
		{:else}
			{t('Everything you recorded is still saved. Check your connection and try again.')}
		{/if}
	</p>
	<div class="mt-7 flex flex-wrap justify-center gap-3">
		{#if !missing}
			<button type="button" class="button-primary" onclick={() => location.reload()}
				>{t('Try again')}</button
			>
		{/if}
		<a href={resolve('/')} class={missing ? 'button-primary' : 'button-ghost'}
			>{t('Your workouts')}</a
		>
	</div>
</section>
