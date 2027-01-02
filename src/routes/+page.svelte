<script lang="ts">
	import { resolve } from '$app/paths';
	import { say, useI18n } from '$lib/i18n';
	import NewWorkout from '$lib/workouts/NewWorkout.svelte';
	import TrainAgain from '$lib/workouts/TrainAgain.svelte';

	let { data } = $props();
	const { t, date, workoutTitle } = useI18n();

	const lifecycleLabels = {
		planned: say('Planned'),
		active: say('In progress'),
		finished: say('Finished')
	};
</script>

<svelte:head><title>{t('Your training')} · PumpPal</title></svelte:head>

<div class="space-y-10">
	{#if data.active.length > 0}
		<section aria-label={t('Training in progress')} class="grid gap-3">
			<h1 class="sr-only">{t('Your training')}</h1>
			{#each data.active as workout (workout.id)}
				<a
					href={resolve('/workouts/[workoutId]/live', { workoutId: String(workout.id) })}
					class="flex items-center justify-between gap-4 rounded-2xl border border-[#c8ff3d]/45 bg-[#c8ff3d]/8 px-5 py-4 text-white no-underline hover:bg-[#c8ff3d]/14"
				>
					<span>
						<strong class="block text-lg font-black">{workoutTitle(workout)}</strong>
						<span class="text-sm text-[#b1c0b8]"
							>{t('Training in progress. The clock is running.')}</span
						>
					</span>
					<span class="flex-none font-black text-[#c8ff3d]">{t('Resume')} →</span>
				</a>
			{/each}
		</section>
	{:else if data.repeatable.length > 0}
		<TrainAgain workouts={data.repeatable} />
	{:else}
		<section class="sport-stripe surface relative px-6 py-8 sm:px-10 sm:py-11">
			<div class="relative z-10 flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
				<div class="max-w-2xl">
					<p class="eyebrow">{t('Performance log')}</p>
					<h1 class="display-title mt-5">
						{t('Built by')}<br /><span class="text-[#c8ff3d]">{t('the work.')}</span>
					</h1>
					<p class="mt-5 max-w-lg text-base leading-7 text-[#9bada4]">
						{t(
							'Every rep counts. Track your workouts, build momentum, and make your progress impossible to ignore.'
						)}
					</p>
				</div>
				<div class="flex flex-wrap items-end gap-7">
					<NewWorkout token={data.newWorkoutToken}>{t('Start training')}</NewWorkout>
				</div>
			</div>
		</section>
	{/if}

	<section>
		<div class="mb-5 flex items-end justify-between gap-4">
			<div>
				<p class="eyebrow">{t('Your history')}</p>
				<h2 class="mt-2 text-2xl font-black tracking-tight text-white sm:text-3xl">
					{t('Recent workouts')}
				</h2>
			</div>
			{#if data.total > 0}<p class="m-0 text-sm font-bold text-[#82958c]">
					{t(data.total === 1 ? '{count} workout' : '{count} workouts', { count: data.total })}
				</p>{/if}
		</div>

		{#if data.workouts.length > 0}
			<ul class="grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
				{#each data.workouts as workout, index (workout.id)}
					<li>
						<a
							href={resolve('/workouts/[workoutId]', { workoutId: String(workout.id) })}
							class="group surface block h-full overflow-hidden p-5 text-white no-underline transition hover:-translate-y-1 hover:border-[#c8ff3d]/35 hover:shadow-[0_22px_60px_rgba(0,0,0,0.3)]"
						>
							<div class="mb-8 flex items-start justify-between">
								<span
									class="grid size-10 place-items-center rounded-xl bg-[#c8ff3d]/8 text-[#c8ff3d] transition group-hover:bg-[#c8ff3d] group-hover:text-[#07100c]"
								>
									<svg
										viewBox="0 0 24 24"
										class="size-5"
										fill="none"
										stroke="currentColor"
										stroke-width="2"
										aria-hidden="true"><path d="M6 7v10M3.5 9v6M18 7v10M20.5 9v6M6 12h12" /></svg
									>
								</span><span class="text-4xl font-black leading-none text-white/5"
									>{String(index + 1).padStart(2, '0')}</span
								>
							</div>
							<p
								class="m-0 text-[0.68rem] font-extrabold uppercase tracking-[0.14em] text-[#3ee8cf]"
							>
								{date(workout.date)} · {t(lifecycleLabels[workout.lifecycle])}
							</p>
							<h3 class="mt-2 text-xl font-black tracking-tight">
								{workoutTitle(workout)}
							</h3>
							{#if workout.notes}<p class="mt-3 line-clamp-2 text-sm leading-6 text-[#82958c]">
									{workout.notes}
								</p>{/if}
							<div
								class="mt-6 flex items-center justify-between border-t border-white/6 pt-4 text-xs font-bold text-[#70847a]"
							>
								<span>{t('Open')}</span><span
									class="text-[#c8ff3d] transition-transform group-hover:translate-x-1">→</span
								>
							</div>
						</a>
					</li>
				{/each}
			</ul>
			{#if data.workouts.length < data.total}
				<div class="mt-7 text-center">
					<a
						href={resolve('/') + `?pages=${data.pages + 1}`}
						class="button-secondary"
						data-sveltekit-noscroll
						data-sveltekit-keepfocus
						data-sveltekit-replacestate>{t('Show older workouts')}</a
					>
				</div>
			{/if}
		{:else}
			<div class="surface flex flex-col items-center px-6 py-14 text-center">
				<span class="grid size-16 place-items-center rounded-2xl bg-[#c8ff3d]/8 text-[#c8ff3d]"
					><svg
						viewBox="0 0 24 24"
						class="size-8"
						fill="none"
						stroke="currentColor"
						stroke-width="1.7"
						aria-hidden="true"><path d="M6 7v10M3.5 9v6M18 7v10M20.5 9v6M6 12h12" /></svg
					></span
				>
				<h2 class="mt-5 text-2xl font-black">{t('No workouts yet.')}</h2>
				<p class="mt-2 max-w-md text-sm leading-6 text-[#82958c]">
					{t('Every workout you plan or finish is listed here.')}
				</p>
			</div>
		{/if}
	</section>
</div>
