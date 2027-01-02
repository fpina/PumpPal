<script lang="ts">
	import { say, useI18n } from '$lib/i18n';
	import type { ExerciseView } from '$lib/training/application/read-models';
	import type { TargetSuggestion } from '$lib/training/domain/target-suggestion';
	import ActionForm from './ActionForm.svelte';
	import { suggestionReason } from './explanations';
	import { suggestedChange } from './suggested-change';

	const { t, set } = useI18n();

	interface Props {
		entry: ExerciseView;
		suggestion: TargetSuggestion;
	}

	let { entry, suggestion }: Props = $props();
	const id = $props.id();
	let ignored = $state(false);
	let adjusting = $state(false);

	const kinds = {
		increase: say('Move up'),
		hold: say('Hold'),
		back_off: say('Back off')
	};

	const change = $derived(
		suggestion.kind === 'none' ? null : suggestedChange(entry.sets, suggestion.target)
	);
	const scope = $derived.by(() => {
		if (suggestion.kind === 'none' || !change) return '';
		const { working } = change;
		const count = working.length || suggestion.setCount;
		const isOne = count === 1;
		if (working.length === 0) return t(isOne ? 'Add {count} set' : 'Add {count} sets', { count });
		if (working.length === entry.sets.length) {
			return t(isOne ? 'Use for {count} set' : 'Use for {count} sets', { count });
		}
		return isOne
			? t('Use for the heaviest set')
			: t('Use for the heaviest {count} sets', { count });
	});
</script>

{#if suggestion.kind === 'none'}
	<p class="none">
		<strong>{t('No suggested target.')}</strong>
		{t(suggestionReason(suggestion.reason))}
	</p>
{:else if ignored}
	<button type="button" class="link mb-4" onclick={() => (ignored = false)}
		>{t('Show suggested target')}</button
	>
{:else}
	<section class="suggestion" aria-labelledby={`${id}-title`}>
		<div>
			<p id={`${id}-title`} class="title">
				{t('Suggested target')} <span class={suggestion.kind}>{t(kinds[suggestion.kind])}</span>
			</p>
			<p class="target">{set(suggestion.target)}</p>
			<p class="reason">{t(suggestionReason(suggestion.reason))}</p>
		</div>
		{#if change?.alreadyPlanned}
			<p class="planned">{t('✓ Already your target')}</p>
		{:else}
			<ActionForm
				action="?/setWorkingTarget"
				fields={{
					workoutExerciseId: entry.id,
					setCount: suggestion.setCount,
					weightUnit: suggestion.target.weightUnit
				}}
				onsuccess={() => (adjusting = false)}
			>
				{#if adjusting}
					<div class="fields">
						<label>
							<span class="field-label">{t('Reps')}</span>
							<input
								type="number"
								name="reps"
								min="1"
								required
								inputmode="numeric"
								value={suggestion.target.reps}
								class="field-control"
							/>
						</label>
						<label>
							<span class="field-label"
								>{t('Load ({unit})', { unit: suggestion.target.weightUnit })}</span
							>
							<input
								type="number"
								name="weight"
								min="0"
								step="0.01"
								inputmode="decimal"
								placeholder={t('Bodyweight')}
								value={suggestion.target.weight ?? ''}
								class="field-control"
							/>
						</label>
					</div>
				{:else}
					<input type="hidden" name="reps" value={suggestion.target.reps} />
					<input type="hidden" name="weight" value={suggestion.target.weight ?? ''} />
				{/if}
				<div class="actions">
					<button type="submit" class="button-primary !min-h-11 !py-2">{scope}</button>
					<button type="button" class="link" onclick={() => (adjusting = !adjusting)}
						>{t(adjusting ? 'Cancel' : 'Adjust')}</button
					>
					<button type="button" class="link muted" onclick={() => (ignored = true)}
						>{t('Ignore')}</button
					>
				</div>
			</ActionForm>
		{/if}
	</section>
{/if}

<style>
	.none {
		margin: 0 0 1rem;
		color: #9fb0a7;
		font-size: 0.8rem;
		line-height: 1.5;
	}
	.suggestion {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 1rem 2rem;
		margin-bottom: 1.25rem;
		border: 1px solid rgba(62, 232, 207, 0.22);
		border-radius: 0.9rem;
		background: rgba(62, 232, 207, 0.05);
		padding: 1rem 1.15rem;
	}
	.title {
		margin: 0;
		color: #9fb0a7;
		font-size: 0.8rem;
		font-weight: 750;
	}
	.title span {
		margin-left: 0.4rem;
		border-radius: 99px;
		background: rgba(255, 255, 255, 0.07);
		padding: 0.2rem 0.6rem;
		color: #d5dfda;
	}
	.title .increase {
		background: rgba(200, 255, 61, 0.12);
		color: var(--lime);
	}
	.title .back_off {
		background: rgba(255, 122, 69, 0.14);
		color: #ff9a70;
	}
	.target {
		margin: 0.35rem 0 0;
		font-size: 1.4rem;
		font-weight: 900;
	}
	.reason {
		max-width: 32rem;
		margin: 0.15rem 0 0;
		color: #b1c0b8;
		font-size: 0.85rem;
		line-height: 1.5;
	}
	.planned {
		margin: 0;
		color: var(--aqua);
		font-size: 0.85rem;
		font-weight: 800;
	}
	.fields {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.75rem;
		max-width: 18rem;
		margin-bottom: 0.75rem;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.25rem 0.75rem;
	}
	.link {
		min-width: 2.75rem;
		min-height: 2.75rem;
		color: var(--aqua);
		font-size: 0.85rem;
		font-weight: 750;
	}
	.link.muted {
		color: #b1c0b8;
	}
</style>
