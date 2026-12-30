<script lang="ts">
	import { resolve } from '$app/paths';
	import { currentWorkoutDate } from '$lib/workout-date';
	import ActionForm from '$lib/workouts/ActionForm.svelte';
	import { onMount } from 'svelte';

	let { data, form } = $props();
	let localToday = $state('');

	onMount(() => {
		localToday = currentWorkoutDate();
	});
</script>

<svelte:head><title>New workout · PumpPal</title></svelte:head>

<section class="mx-auto max-w-5xl">
	<a href={resolve('/')} class="back-link">← Back to workouts</a>
	<div class="mt-5 grid gap-5 lg:grid-cols-[1fr_0.48fr]">
		<div class="surface p-6 sm:p-9">
			<p class="eyebrow">New session</p>
			<h1 class="page-title mt-5">Log the work.</h1>
			<p class="mt-4 max-w-xl text-sm leading-6 text-[#8da097]">
				Name the session, set the date, and capture the context. You’ll add exercises and sets on
				the next screen.
			</p>

			{#if form?.message}<p class="status-message mt-5">{form.message}</p>{/if}

			<ActionForm
				action="?/create"
				fields={{ creationToken: data.creationToken }}
				class="mt-7 space-y-5"
			>
				{#snippet children({ rejection })}
					{@const errors = rejection?.errors ?? form?.errors}
					{@const values = rejection?.values ?? form?.values}
					<div>
						<label for="date" class="field-label">Workout Date</label><input
							type="date"
							id="date"
							name="date"
							value={values?.date ?? localToday}
							required
							class="field-control"
						/>{#if errors?.date}<p class="field-error">{errors.date[0]}</p>{/if}
					</div>
					<div>
						<label for="name" class="field-label"
							>Workout name <span class="normal-case tracking-normal text-[#61756b]"
								>— optional</span
							></label
						><input
							type="text"
							id="name"
							name="name"
							value={values?.name ?? ''}
							maxlength="255"
							placeholder="Push day, heavy legs, morning run…"
							class="field-control"
						/>{#if errors?.name}<p class="field-error">{errors.name[0]}</p>{/if}
					</div>
					<div>
						<label for="notes" class="field-label"
							>Session notes <span class="normal-case tracking-normal text-[#61756b]"
								>— optional</span
							></label
						><textarea
							id="notes"
							name="notes"
							rows="5"
							maxlength="2000"
							placeholder="Goals, energy level, focus for today…"
							class="field-control resize-y">{values?.notes ?? ''}</textarea
						>{#if errors?.notes}<p class="field-error">{errors.notes[0]}</p>{/if}
					</div>
					<button type="submit" class="button-primary w-full sm:w-auto"
						>Save & build workout <span aria-hidden="true">→</span></button
					>
				{/snippet}
			</ActionForm>
		</div>

		<aside class="space-y-5">
			<div class="sport-stripe surface p-6">
				<span class="grid size-11 place-items-center rounded-xl bg-[#c8ff3d]/10 text-[#c8ff3d]"
					><svg
						viewBox="0 0 24 24"
						class="size-6"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						aria-hidden="true"><path d="M13 2L4.5 13h6L9 22l8.5-12h-6L13 2z" /></svg
					></span
				>
				<h2 class="mt-5 text-xl font-black">Make it specific.</h2>
				<p class="mt-2 text-sm leading-6 text-[#82958c]">
					Clear session names make your history easier to scan and your routines easier to repeat.
				</p>
			</div>
			<div class="surface-soft p-5">
				<p class="text-[0.65rem] font-extrabold uppercase tracking-[0.16em] text-[#3ee8cf]">
					Today’s cue
				</p>
				<p class="mt-2 text-sm font-semibold leading-6 text-[#b5c3bc]">
					Quality reps. Full range. Leave the ego outside.
				</p>
			</div>
		</aside>
	</div>
</section>
