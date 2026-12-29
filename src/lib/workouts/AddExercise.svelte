<script lang="ts">
	import { enhance } from '$app/forms';
	import type { CatalogEntry } from '$lib/training/application/read-models';
	import { rejectionOf, type FormFeedback } from './form-feedback';

	interface Props {
		catalog: CatalogEntry[];
		feedback: FormFeedback;
	}

	let { catalog, feedback }: Props = $props();

	const addRejection = $derived(rejectionOf(feedback, 'addExercise'));
	const createRejection = $derived(rejectionOf(feedback, 'createExercise'));
</script>

{#snippet rejected(rejection: ReturnType<typeof rejectionOf>)}
	{@const error = Object.values(rejection?.errors ?? {}).flat()[0]}
	{#if error}<p class="field-error">{error}</p>{/if}
{/snippet}

{#snippet optional()}
	<span class="normal-case tracking-normal text-[#8da097]">— optional</span>
{/snippet}

<div class="grid gap-5 lg:grid-cols-2">
	<form method="POST" action="?/addExercise" use:enhance class="surface p-5 sm:p-7">
		<h3 class="m-0 text-lg font-black">Exercise Catalog</h3>
		<p class="mt-0.5 text-xs text-[#8da097]">Reuse a movement you already know.</p>
		<div class="mt-5">
			<label for="exerciseId" class="field-label">Choose exercise</label>
			<select
				id="exerciseId"
				name="exerciseId"
				required
				disabled={catalog.length === 0}
				class="field-control"
			>
				<option value="">Select an exercise</option>
				{#each catalog as exercise (exercise.id)}
					<option value={exercise.id}
						>{exercise.name}{exercise.muscleGroup ? ` · ${exercise.muscleGroup}` : ''}</option
					>
				{/each}
			</select>
		</div>
		<div class="mt-4">
			<label for="exerciseNotes" class="field-label">Notes {@render optional()}</label>
			<input
				id="exerciseNotes"
				name="notes"
				maxlength="1000"
				class="field-control"
				placeholder="Tempo, setup, target…"
			/>
		</div>
		<button type="submit" disabled={catalog.length === 0} class="button-primary mt-5 w-full"
			>Add from Catalog</button
		>
		{@render rejected(addRejection)}
	</form>

	<form method="POST" action="?/createExercise" use:enhance class="surface p-5 sm:p-7">
		<h3 class="m-0 text-lg font-black">New Custom Exercise</h3>
		<p class="mt-0.5 text-xs text-[#8da097]">Private to your Exercise Catalog.</p>
		<div class="mt-5">
			<label for="newExerciseName" class="field-label">Exercise name</label>
			<input
				id="newExerciseName"
				name="name"
				maxlength="255"
				value={createRejection?.values.name ?? ''}
				required
				class="field-control"
				placeholder="e.g. Bulgarian split squat"
			/>
		</div>
		<div class="mt-4">
			<label for="muscleGroup" class="field-label">Muscle group {@render optional()}</label>
			<input
				id="muscleGroup"
				name="muscleGroup"
				maxlength="100"
				value={createRejection?.values.muscleGroup ?? ''}
				placeholder="Chest, back, legs…"
				class="field-control"
			/>
		</div>
		<button type="submit" class="button-secondary mt-5 w-full">Create & add</button>
		{@render rejected(createRejection)}
	</form>
</div>
