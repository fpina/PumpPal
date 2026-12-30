<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';

	const missing = $derived(page.status === 404);
</script>

<svelte:head><title>{missing ? 'Not found' : 'Something went wrong'} · PumpPal</title></svelte:head>

<section class="surface mx-auto max-w-xl px-6 py-14 text-center">
	<h1 class="text-2xl font-black">
		{missing ? (page.error?.message ?? 'Not found') : 'This page did not load'}
	</h1>
	<p class="mx-auto mt-3 max-w-md text-sm leading-6 text-[#9fb0a7]">
		{#if missing}
			It may have been deleted, or it belongs to another account.
		{:else}
			Everything you recorded is still saved. Check your connection and try again.
		{/if}
	</p>
	<div class="mt-7 flex flex-wrap justify-center gap-3">
		{#if !missing}
			<button type="button" class="button-primary" onclick={() => location.reload()}
				>Try again</button
			>
		{/if}
		<a href={resolve('/')} class={missing ? 'button-primary' : 'button-ghost'}>Your workouts</a>
	</div>
</section>
