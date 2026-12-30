<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatWorkoutDate } from '$lib/workout-date';
	import AddExercise from '$lib/workouts/AddExercise.svelte';
	import PrescriptionDetails from '$lib/workouts/PrescriptionDetails.svelte';
	import PrescriptionExercise from '$lib/workouts/PrescriptionExercise.svelte';
	import RepeatWorkout from '$lib/workouts/RepeatWorkout.svelte';

	let { data, form } = $props();

	const workout = $derived(data.workout);
	const editable = $derived(workout.capabilities.canEditPrescription);
	const setCount = $derived(workout.exercises.reduce((count, { sets }) => count + sets.length, 0));
</script>

<svelte:head><title>{workout.name || 'Untitled workout'} · PumpPal</title></svelte:head>

<div class="space-y-8">
	<a href={resolve('/')} class="back-link">← Back to workouts</a>

	<section class="sport-stripe surface px-6 py-8 sm:px-9 sm:py-10">
		<div class="relative z-10 flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
			<div class="max-w-3xl">
				<p class="eyebrow">{formatWorkoutDate(workout.date, undefined, 'long')}</p>
				<h1 class="page-title mt-5">{workout.name || 'Untitled workout'}</h1>
				{#if workout.notes}
					<p class="mt-5 max-w-2xl whitespace-pre-wrap text-sm leading-6 text-[#92a49b]">
						{workout.notes}
					</p>
				{/if}
			</div>
			<div class="flex flex-col items-start gap-5 lg:items-end">
				<a
					href={resolve('/workouts/[workoutId]/live', { workoutId: String(workout.id) })}
					class={workout.capabilities.canResume ? 'button-primary' : 'button-secondary'}
				>
					{workout.capabilities.canStart
						? 'Start Training Session'
						: workout.capabilities.canResume
							? 'Resume Training Session'
							: 'View finished Training Session'}
				</a>
				<div class="flex flex-wrap gap-7">
					<div class="metric">
						<strong>{workout.exercises.length}</strong><span
							>{workout.exercises.length === 1 ? 'Exercise' : 'Exercises'}</span
						>
					</div>
					<div class="metric !border-[#3ee8cf]">
						<strong>{setCount}</strong><span>Total sets</span>
					</div>
				</div>
				<RepeatWorkout workoutId={workout.id} repeatToken={data.repeatToken} />
			</div>
		</div>
	</section>

	{#if !editable}
		<p class="status-message">
			This Training Session has historical results. Its Workout Prescription and Set Results are
			locked; reopening only appends active time.
		</p>
	{:else if workout.lifecycle === 'active'}
		<p class="status-message !border-[#3ee8cf]/25 !bg-[#3ee8cf]/8 !text-[#6ff5df]">
			This Training Session is active. You can leave this page and resume without losing its timer.
		</p>
	{/if}

	<PrescriptionDetails {workout} />

	{#if form?.message}
		<p
			role="status"
			class={`status-message ${form.success ? '!border-[#3ee8cf]/25 !bg-[#3ee8cf]/8 !text-[#6ff5df]' : ''}`}
		>
			{form.message}
		</p>
	{/if}

	<section class="space-y-5">
		<div>
			<p class="eyebrow">Session build</p>
			<h2 class="mt-2 text-2xl font-black tracking-tight text-white sm:text-3xl">
				Exercises & sets
			</h2>
		</div>

		{#each workout.exercises as entry, index (entry.id)}
			<PrescriptionExercise
				{entry}
				isLast={index === workout.exercises.length - 1}
				{editable}
				suggestion={data.suggestions[entry.exercise.id]}
			/>
		{:else}
			<div class="surface px-6 py-12 text-center">
				<h3 class="text-xl font-black">Build your first movement</h3>
				<p class="mt-2 text-sm text-[#8da097]">Add an exercise below, then start stacking sets.</p>
			</div>
		{/each}
	</section>

	{#if editable}
		<section>
			<p class="eyebrow">Add movement</p>
			<h2 class="mb-5 mt-2 text-2xl font-black tracking-tight text-white">Grow the session</h2>
			<AddExercise
				catalog={data.availableExercises}
				knownExerciseCount={workout.exercises.length}
			/>
		</section>
	{/if}
</div>
