<script lang="ts">
	import { enhance } from '$app/forms';
	import type { ExerciseView } from '$lib/training/application/read-models';
	import { formatSetPerformance } from '$lib/training/domain/set-performance';
	import { workingSets, type TargetSuggestion } from '$lib/training/domain/target-suggestion';
	import { rejectionOf, type FormFeedback } from './form-feedback';

	interface Props {
		entry: ExerciseView;
		suggestion: TargetSuggestion;
		feedback: FormFeedback;
	}

	let { entry, suggestion, feedback }: Props = $props();
	const id = $props.id();
	let ignored = $state(false);
	let adjusting = $state(false);
	let saving = $state(false);

	const kinds = { increase: 'Move up', hold: 'Hold', back_off: 'Back off' };

	const working = $derived(workingSets(entry.sets, (target) => target));
	const suggested = $derived(
		suggestion.kind === 'none' ? null : formatSetPerformance(suggestion.target)
	);
	/** Nothing to accept when the working sets already aim for it. */
	const alreadyPlanned = $derived(
		working.length > 0 && working.every((target) => formatSetPerformance(target) === suggested)
	);
	const scope = $derived.by(() => {
		if (suggestion.kind === 'none') return '';
		const count = working.length || suggestion.setCount;
		const sets = `${count} ${count === 1 ? 'set' : 'sets'}`;
		if (working.length === 0) return `Add ${sets}`;
		if (working.length === entry.sets.length) return `Use for ${sets}`;
		return `Use for the heaviest ${count === 1 ? 'set' : sets}`;
	});
	const rejection = $derived(
		rejectionOf(
			feedback,
			'setWorkingTarget',
			({ workoutExerciseId }) => workoutExerciseId === String(entry.id)
		)
	);
	const error = $derived(
		rejection && (Object.values(rejection.errors).flat()[0] ?? rejection.message)
	);
</script>

{#if suggestion.kind === 'none'}
	<p class="none"><strong>No suggested target.</strong> {suggestion.reason}</p>
{:else if ignored}
	<button type="button" class="link mb-4" onclick={() => (ignored = false)}
		>Show suggested target</button
	>
{:else}
	<section class="suggestion" aria-labelledby={`${id}-title`}>
		<div>
			<p id={`${id}-title`} class="title">
				Suggested target <span class={suggestion.kind}>{kinds[suggestion.kind]}</span>
			</p>
			<p class="target">{suggested}</p>
			<p class="reason">{suggestion.reason}</p>
		</div>
		{#if alreadyPlanned}
			<p class="planned">✓ Already your target</p>
		{:else}
			<form
				method="POST"
				action="?/setWorkingTarget"
				use:enhance={() => {
					saving = true;
					return async ({ result, update }) => {
						await update({ reset: false });
						saving = false;
						if (result.type === 'success') adjusting = false;
					};
				}}
			>
				<input type="hidden" name="workoutExerciseId" value={entry.id} />
				<input type="hidden" name="setCount" value={suggestion.setCount} />
				<input type="hidden" name="weightUnit" value={suggestion.target.weightUnit} />
				{#if adjusting}
					<div class="fields">
						<label>
							<span class="field-label">Reps</span>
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
							<span class="field-label">Load ({suggestion.target.weightUnit})</span>
							<input
								type="number"
								name="weight"
								min="0"
								step="0.01"
								inputmode="decimal"
								placeholder="Bodyweight"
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
					<button type="submit" disabled={saving} class="button-primary !min-h-11 !py-2"
						>{scope}</button
					>
					<button type="button" class="link" onclick={() => (adjusting = !adjusting)}
						>{adjusting ? 'Cancel' : 'Adjust'}</button
					>
					<button type="button" class="link muted" onclick={() => (ignored = true)}>Ignore</button>
				</div>
				{#if error}<p class="field-error" role="alert">{error}</p>{/if}
			</form>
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
