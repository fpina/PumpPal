<script lang="ts">
	import { enhance } from '$app/forms';
	import type { TrainingView } from '$lib/training/application/read-models';
	import ConfirmForm from './ConfirmForm.svelte';
	import { rejectionOf, type FormFeedback } from './form-feedback';

	interface Props {
		workout: Pick<TrainingView, 'id' | 'name' | 'date' | 'notes' | 'capabilities'>;
		feedback: FormFeedback;
	}

	let { workout, feedback }: Props = $props();
	const errors = $derived(rejectionOf(feedback, 'updateWorkout')?.errors);
</script>

{#if workout.capabilities.canEditPrescription}
	<details class="surface group overflow-hidden">
		<summary
			class="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-bold text-white sm:px-7"
		>
			<span>Edit workout details</span>
			<span aria-hidden="true" class="text-[#c8ff3d] transition group-open:rotate-45">+</span>
		</summary>
		<div class="border-t border-white/6 p-5 sm:p-7">
			<form
				method="POST"
				action="?/updateWorkout"
				use:enhance={() =>
					({ update }) =>
						update({ reset: false })}
				class="grid gap-4 lg:grid-cols-2"
			>
				<input type="hidden" name="workoutId" value={workout.id} />
				<div>
					<label for="workout-name" class="field-label">Workout name</label>
					<input
						id="workout-name"
						name="name"
						maxlength="255"
						value={workout.name ?? ''}
						class="field-control"
					/>
					{#if errors?.name}<p class="field-error">{errors.name[0]}</p>{/if}
				</div>
				<div>
					<label for="workout-date" class="field-label">Workout Date</label>
					<input
						id="workout-date"
						type="date"
						name="date"
						value={workout.date}
						required
						class="field-control"
					/>
					{#if errors?.date}<p class="field-error">{errors.date[0]}</p>{/if}
				</div>
				<div class="lg:col-span-2">
					<label for="workout-notes" class="field-label">Notes</label>
					<textarea
						id="workout-notes"
						name="notes"
						maxlength="2000"
						rows="3"
						class="field-control"
						value={workout.notes ?? ''}
					></textarea>
					{#if errors?.notes}<p class="field-error">{errors.notes[0]}</p>{/if}
				</div>
				<button type="submit" class="button-primary justify-self-start">Save workout</button>
			</form>
			{#if workout.capabilities.canDeletePrescription}
				<div class="mt-5 border-t border-white/6 pt-5">
					<ConfirmForm
						action="?/deleteWorkout"
						fields={{ workoutId: workout.id }}
						question="Delete this workout?"
						consequence="Its exercises and sets are deleted too. This cannot be undone."
						confirmLabel="Delete for good"
						class="button-ghost !border-red-400/25 !text-red-300 hover:!bg-red-400/10"
					>
						Delete workout
					</ConfirmForm>
				</div>
			{/if}
		</div>
	</details>
{/if}
