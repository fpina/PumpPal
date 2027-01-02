<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { createI18n, provideI18n } from '$lib/i18n';
	import LanguageSwitch from '$lib/i18n/LanguageSwitch.svelte';
	import { rememberTimeZone } from '$lib/workout-date';
	import NewWorkout from '$lib/workouts/NewWorkout.svelte';
	import StaleNotice from '$lib/workouts/StaleNotice.svelte';
	import { onMount, untrack } from 'svelte';
	import '../app.css';

	let { children, data } = $props();

	// Changing the language loads the page again, so it stays the same for as long as this exists.
	const { t } = provideI18n(untrack(() => createI18n(data.language, data.locale)));
	/** A workout page ends with a bar of its own, and may hold something that is not saved yet. */
	const hasFooter = $derived(!page.route.id?.startsWith('/workouts'));

	onMount(rememberTimeZone);
</script>

<header class="sticky top-0 z-50 border-b border-white/6 bg-[#07100c]/86 backdrop-blur-xl">
	<nav class="app-container flex h-[4.5rem] items-center justify-between">
		<a href={resolve('/')} class="group flex items-center gap-2.5 text-white no-underline">
			<span
				class="grid size-9 rotate-3 place-items-center rounded-xl bg-[#c8ff3d] text-[#07100c] shadow-[0_0_28px_rgba(200,255,61,0.18)] transition-transform group-hover:-rotate-3"
			>
				<svg
					viewBox="0 0 24 24"
					class="size-5"
					fill="none"
					stroke="currentColor"
					stroke-width="2.5"
					aria-hidden="true"><path d="M6 7v10M3.5 9v6M18 7v10M20.5 9v6M6 12h12" /></svg
				>
			</span>
			<span class="text-lg font-black tracking-[-0.04em] max-[359px]:sr-only"
				>PUMP<span class="text-[#c8ff3d]">PAL</span></span
			>
		</a>

		<div class="flex items-center gap-1.5 sm:gap-3">
			{#if data.user}
				<div class="mr-1 hidden items-center gap-2 border-r border-white/8 pr-4 md:flex">
					<span
						class="grid size-8 place-items-center rounded-full bg-[#3ee8cf]/12 text-xs font-black text-[#3ee8cf]"
						>{data.user.name.slice(0, 1).toUpperCase()}</span
					>
					<p class="m-0 text-xs font-bold text-white">{data.user.name}</p>
				</div>
				<a
					href={resolve('/progress')}
					class="button-ghost !min-h-10 !px-3"
					aria-label={t('Progress')}
				>
					<svg
						viewBox="0 0 24 24"
						class="size-4"
						fill="none"
						stroke="currentColor"
						stroke-width="2.5"
						aria-hidden="true"><path d="M5 20v-6M12 20V4M19 20v-9" /></svg
					>
					<span class="hidden sm:inline">{t('Progress')}</span>
				</a>
				<NewWorkout
					token={data.newWorkoutToken}
					class="button-primary !min-h-10 !px-3 sm:!px-4"
					inHeader
				>
					<svg
						viewBox="0 0 24 24"
						class="size-4"
						fill="none"
						stroke="currentColor"
						stroke-width="2.5"
						aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg
					>
					<span class="hidden sm:inline">{t('New workout')}</span><span class="sm:hidden"
						>{t('New')}</span
					>
				</NewWorkout>
				<form method="POST" action="/auth/logout">
					<button type="submit" class="button-ghost !min-h-10 !px-3" aria-label={t('Sign out')}>
						<svg
							viewBox="0 0 24 24"
							class="size-4"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							aria-hidden="true"
							><path d="M10 17l5-5-5-5M15 12H3M15 4h4a2 2 0 012 2v12a2 2 0 01-2 2h-4" /></svg
						>
						<span class="hidden lg:inline">{t('Sign out')}</span>
					</button>
				</form>
			{:else}
				<a href={resolve('/auth')} class="button-ghost !min-h-10">{t('Sign in')}</a>
				<a href={resolve('/auth/register')} class="button-primary !min-h-10">{t('Join now')}</a>
			{/if}
		</div>
	</nav>
</header>

<main class="app-container py-8 sm:py-12">
	{@render children()}
</main>

{#if hasFooter}
	<footer class="app-container pb-8"><LanguageSwitch /></footer>
{/if}

<StaleNotice />
