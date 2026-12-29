<script lang="ts">
	import { enhance } from '$app/forms';
	import type { SetView } from '$lib/training/application/read-models';
	import ConfirmForm from './ConfirmForm.svelte';
	import Dialog from './Dialog.svelte';
	import { rejectionOf, type FormFeedback } from './form-feedback';
	import SetTargetFields from './SetTargetFields.svelte';

	interface Props {
		target: SetView;
		prescriptionExerciseId: number;
		exerciseName: string;
		feedback: FormFeedback;
	}

	let { target, prescriptionExerciseId, exerciseName, feedback }: Props = $props();
	let dialog: Dialog;
	let saving = $state(false);

	const rejection = $derived(
		rejectionOf(feedback, 'updateSet', ({ setId }) => setId === String(target.id))
	);
	const stored = $derived({
		setNumber: String(target.setNumber),
		reps: String(target.reps),
		weight: String(target.weight ?? ''),
		weightUnit: target.weightUnit,
		restTimeSeconds: String(target.restSeconds ?? '')
	});
</script>

<button
	type="button"
	class="edit"
	aria-label={`Edit set ${target.setNumber} of ${exerciseName}`}
	onclick={() => dialog.open()}>Edit</button
>

<Dialog bind:this={dialog} title={`${exerciseName}: edit set ${target.setNumber}`}>
	{#snippet children(close)}
		<form
			method="POST"
			action="?/updateSet"
			class="grid grid-cols-2 gap-3"
			use:enhance={() => {
				saving = true;
				return async ({ result, update }) => {
					await update({ reset: false });
					saving = false;
					if (result.type === 'success') close();
				};
			}}
		>
			<input type="hidden" name="setId" value={target.id} />
			<input type="hidden" name="workoutExerciseId" value={prescriptionExerciseId} />
			<SetTargetFields values={stored} errors={rejection?.errors} />
			<button type="submit" disabled={saving} class="button-primary self-end">Save set</button>
		</form>
		{#if rejection}<p class="field-error" role="alert">{rejection.message}</p>{/if}
		<div class="mt-5 border-t border-white/6 pt-4">
			<ConfirmForm
				action="?/deleteSet"
				fields={{ setId: target.id }}
				question={`Delete set ${target.setNumber}?`}
				consequence="The sets after it move up one number."
				confirmLabel="Delete set"
				class="min-h-11 text-sm font-bold text-red-300 hover:text-red-200"
			>
				Delete set
			</ConfirmForm>
		</div>
	{/snippet}
</Dialog>

<style>
	.edit {
		min-width: 2.75rem;
		min-height: 2.75rem;
		color: var(--aqua);
		font-size: 0.8rem;
		font-weight: 750;
	}
	.edit:hover {
		color: #6ff5df;
	}
</style>
