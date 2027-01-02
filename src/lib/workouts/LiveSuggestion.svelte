<script lang="ts">
	import { useI18n } from '$lib/i18n';
	import type { ExerciseView, SetView } from '$lib/training/application/read-models';
	import type { TargetSuggestion } from '$lib/training/domain/target-suggestion';
	import ActionForm from './ActionForm.svelte';
	import { suggestionReason } from './explanations';
	import { suggestedChange } from './suggested-change';

	const { t, set } = useI18n();

	interface Props {
		entry: ExerciseView;
		suggestion: TargetSuggestion;
		/** The set to do now. */
		target: SetView;
		disabled: boolean;
		onaccept: () => void;
	}

	let { entry, suggestion, target, disabled, onaccept }: Props = $props();

	/**
	 * Offered at a working set. Accepting changes all of them, which is only possible, and
	 * only fair to compare afterwards, before any is done.
	 */
	const change = $derived.by(() => {
		if (suggestion.kind === 'none') return null;
		const { working, alreadyPlanned } = suggestedChange(entry.sets, suggestion.target);
		const isWorking = working.some(({ id }) => id === target.id);
		const canChange = working.every(({ capabilities }) => capabilities.canEdit);
		if (alreadyPlanned || !isWorking || !canChange) return null;
		return { setCount: working.length };
	});
</script>

{#if change && suggestion.kind !== 'none'}
	<ActionForm
		action="?/setWorkingTarget"
		fields={{
			workoutExerciseId: entry.id,
			setCount: change.setCount,
			reps: suggestion.target.reps,
			weight: suggestion.target.weight ?? '',
			weightUnit: suggestion.target.weightUnit
		}}
		class="live-suggestion"
		onsuccess={onaccept}
	>
		<p>{t(suggestionReason(suggestion.reason))}</p>
		<button type="submit" {disabled}
			>{change.setCount > 1
				? t('Use suggested {set} for {count} sets', {
						set: set(suggestion.target),
						count: change.setCount
					})
				: t('Use suggested {set}', { set: set(suggestion.target) })}</button
		>
	</ActionForm>
{/if}

<style>
	:global(.live-suggestion) {
		margin-top: 0.9rem;
	}
	p {
		margin: 0 0 0.45rem;
		color: #b1c0b8;
		font-size: 0.8rem;
		line-height: 1.45;
	}
	button {
		width: 100%;
		min-height: 3rem;
		border: 1px solid rgba(62, 232, 207, 0.38);
		border-radius: 0.8rem;
		background: rgba(62, 232, 207, 0.08);
		padding: 0.4rem 0.75rem;
		color: var(--aqua);
		font-size: 0.9rem;
		font-weight: 800;
		touch-action: manipulation;
	}
</style>
