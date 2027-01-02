<script lang="ts">
	import { useI18n } from '$lib/i18n';
	import type { TrainingView } from '$lib/training/application/read-models';
	import ActionForm from './ActionForm.svelte';
	import ConfirmForm from './ConfirmForm.svelte';

	const { t, workoutTitle } = useI18n();

	interface Props {
		workout: Pick<TrainingView, 'id' | 'name' | 'date' | 'notes' | 'capabilities'>;
	}

	let { workout }: Props = $props();
</script>

{#if workout.capabilities.canEditPrescription}
	<details class="surface group overflow-hidden">
		<summary
			class="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-bold text-white sm:px-7"
		>
			<span>{t('Name, date & notes')}</span>
			<span aria-hidden="true" class="text-[#c8ff3d] transition group-open:rotate-45">+</span>
		</summary>
		<div class="border-t border-white/6 p-5 sm:p-7">
			<ActionForm
				action="?/updateWorkout"
				fields={{ workoutId: workout.id }}
				class="grid gap-4 lg:grid-cols-2"
			>
				{#snippet children({ rejection })}
					<div>
						<label for="workout-name" class="field-label">{t('Workout name')}</label>
						<input
							id="workout-name"
							name="name"
							maxlength="255"
							value={rejection?.values?.name ?? workout.name ?? ''}
							placeholder={workoutTitle({ name: null, date: workout.date })}
							class="field-control"
						/>
						{#if rejection?.errors?.name}<p class="field-error">
								{t(rejection.errors.name[0])}
							</p>{/if}
					</div>
					<div>
						<label for="workout-date" class="field-label">{t('Date')}</label>
						<input
							id="workout-date"
							type="date"
							name="date"
							value={rejection?.values?.date ?? workout.date}
							required
							class="field-control"
						/>
						{#if rejection?.errors?.date}<p class="field-error">
								{t(rejection.errors.date[0])}
							</p>{/if}
					</div>
					<div class="lg:col-span-2">
						<label for="workout-notes" class="field-label">{t('Notes')}</label>
						<textarea
							id="workout-notes"
							name="notes"
							maxlength="2000"
							rows="3"
							class="field-control"
							value={rejection?.values?.notes ?? workout.notes ?? ''}
						></textarea>
						{#if rejection?.errors?.notes}<p class="field-error">
								{t(rejection.errors.notes[0])}
							</p>{/if}
					</div>
					<button type="submit" class="button-primary justify-self-start"
						>{t('Save workout')}</button
					>
				{/snippet}
			</ActionForm>
			{#if workout.capabilities.canDeletePrescription}
				<div class="mt-5 border-t border-white/6 pt-5">
					<ConfirmForm
						action="?/deleteWorkout"
						fields={{ workoutId: workout.id }}
						question={t('Delete this workout?')}
						consequence={t('Its exercises and sets are deleted too. This cannot be undone.')}
						confirmLabel={t('Delete for good')}
						class="button-ghost !border-red-400/25 !text-red-300 hover:!bg-red-400/10"
					>
						{t('Delete workout')}
					</ConfirmForm>
				</div>
			{/if}
		</div>
	</details>
{/if}
