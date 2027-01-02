<script lang="ts">
	import { resolve } from '$app/paths';
	import { useI18n } from '$lib/i18n';
	import ActionForm from '$lib/workouts/ActionForm.svelte';
	import AddExercise from '$lib/workouts/AddExercise.svelte';
	import PrescriptionDetails from '$lib/workouts/PrescriptionDetails.svelte';
	import PrescriptionExercise from '$lib/workouts/PrescriptionExercise.svelte';
	import RepeatWorkout from '$lib/workouts/RepeatWorkout.svelte';

	let { data, form } = $props();
	const { t, date, workoutTitle } = useI18n();

	const workout = $derived(data.workout);
	const title = $derived(workoutTitle(workout));
	const editable = $derived(workout.capabilities.canEditPrescription);
	const setCount = $derived(workout.exercises.reduce((count, { sets }) => count + sets.length, 0));
	const live = $derived(resolve('/workouts/[workoutId]/live', { workoutId: String(workout.id) }));
	/** Without a set there is nothing to train yet. */
	const canStart = $derived(workout.capabilities.canStart && setCount > 0);

	let exerciseList: HTMLElement;
	/** The next thing to do is to plan its sets. */
	function showNewExercise() {
		const added = exerciseList.querySelector<HTMLElement>(':scope > article:last-of-type');
		added?.focus({ preventScroll: true });
		added?.scrollIntoView({ behavior: 'smooth' });
	}
</script>

<svelte:head><title>{title} · PumpPal</title></svelte:head>

<div class={['space-y-6', (canStart || workout.capabilities.canResume) && 'pb-24']}>
	<a href={resolve('/')} class="back-link">← {t('Back to workouts')}</a>

	<section class="flex flex-wrap items-end justify-between gap-6">
		<div class="max-w-3xl">
			<p class="eyebrow">{date(workout.date, 'long')}</p>
			<h1 class="page-title mt-3">{title}</h1>
			{#if workout.notes}
				<p class="mt-4 max-w-2xl whitespace-pre-wrap text-sm leading-6 text-[#92a49b]">
					{workout.notes}
				</p>
			{/if}
		</div>
		{#if !editable}
			<div class="flex flex-wrap items-end gap-4">
				<RepeatWorkout workoutId={workout.id} repeatToken={data.repeatToken} />
				{#if !workout.capabilities.canResume}
					<a href={live} class="button-secondary">{t('See results')}</a>
				{/if}
			</div>
		{/if}
	</section>

	{#if !editable}
		<p class="status-message">
			{t(
				'You have finished this workout, so its plan can no longer change. Repeat it to train it again.'
			)}
		</p>
	{/if}

	<PrescriptionDetails {workout} />

	{#if form?.message}
		<p
			role="status"
			class={`status-message ${form.success ? '!border-[#3ee8cf]/25 !bg-[#3ee8cf]/8 !text-[#6ff5df]' : ''}`}
		>
			{t(form.message)}
		</p>
	{/if}

	<div class="space-y-6 empty:hidden" bind:this={exerciseList}>
		{#each workout.exercises as entry, index (entry.id)}
			<PrescriptionExercise
				{entry}
				isLast={index === workout.exercises.length - 1}
				{editable}
				suggestion={data.suggestions[entry.exercise.id]}
				setDefaults={data.setDefaults}
			/>
		{/each}
	</div>

	{#if editable}
		<section>
			<h2 class="mb-4 text-2xl font-black tracking-tight text-white">
				{t(workout.exercises.length === 0 ? 'What are you training?' : 'Add another exercise')}
			</h2>
			<AddExercise
				catalog={data.availableExercises}
				knownExerciseCount={workout.exercises.length}
				onadded={showNewExercise}
			/>
		</section>
		{#if workout.exercises.length > 0}
			<section class="surface p-5 sm:p-7">
				<h2 class="mb-4 text-lg font-black text-white">{t('Plan it for another day too')}</h2>
				<RepeatWorkout workoutId={workout.id} repeatToken={data.repeatToken} />
			</section>
		{/if}
	{/if}
</div>

{#if canStart}
	<div class="train-bar">
		<ActionForm action={`${live}?/start`} fields={{ workoutId: workout.id }}>
			{#snippet children({ pending })}
				<button type="submit" class="button-primary" disabled={pending}>
					{t(pending ? 'Starting…' : 'Start training')}
				</button>
			{/snippet}
		</ActionForm>
	</div>
{:else if workout.capabilities.canResume}
	<div class="train-bar"><a href={live} class="button-primary">{t('Resume training')}</a></div>
{/if}

<style>
	.train-bar {
		position: fixed;
		right: 0;
		bottom: 0;
		left: 0;
		z-index: 30;
		padding: 0.8rem max(1rem, calc((100vw - 760px) / 2));
		background: linear-gradient(0deg, #07100c 70%, transparent);
	}
	.train-bar .button-primary {
		width: 100%;
		min-height: 3.4rem;
		font-size: 1rem;
	}
</style>
