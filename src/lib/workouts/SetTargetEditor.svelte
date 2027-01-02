<script lang="ts">
	import { useI18n } from '$lib/i18n';
	import type { SetView } from '$lib/training/application/read-models';
	import ActionForm from './ActionForm.svelte';
	import ConfirmForm from './ConfirmForm.svelte';
	import Dialog from './Dialog.svelte';
	import SetTargetFields from './SetTargetFields.svelte';

	const { t } = useI18n();

	interface Props {
		target: SetView;
		prescriptionExerciseId: number;
		exerciseName: string;
	}

	let { target, prescriptionExerciseId, exerciseName }: Props = $props();
	let dialog: Dialog;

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
	aria-label={t('Edit set {number} of {exercise}', {
		number: target.setNumber,
		exercise: exerciseName
	})}
	onclick={() => dialog.open()}>{t('Edit')}</button
>

<Dialog
	bind:this={dialog}
	title={t('{exercise}: edit set {number}', { exercise: exerciseName, number: target.setNumber })}
>
	{#snippet children(close)}
		<ActionForm
			action="?/updateSet"
			fields={{ setId: target.id, workoutExerciseId: prescriptionExerciseId }}
			class="grid grid-cols-2 gap-3"
			onsuccess={close}
		>
			{#snippet children({ rejection })}
				<SetTargetFields values={{ ...stored, ...rejection?.values }} errors={rejection?.errors} />
				<button type="submit" class="button-primary self-end">{t('Save set')}</button>
			{/snippet}
		</ActionForm>
		<div class="mt-5 border-t border-white/6 pt-4">
			<ConfirmForm
				action="?/deleteSet"
				fields={{ setId: target.id }}
				question={t('Delete set {number}?', { number: target.setNumber })}
				consequence={t('The sets after it move up one number.')}
				confirmLabel={t('Delete set')}
				class="min-h-11 text-sm font-bold text-red-300 hover:text-red-200"
			>
				{t('Delete set')}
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
