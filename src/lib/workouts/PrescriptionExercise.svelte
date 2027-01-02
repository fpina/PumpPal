<script lang="ts">
	import { useI18n } from '$lib/i18n';
	import type { ExerciseView, SetDefaults, SetView } from '$lib/training/application/read-models';
	import type { TargetSuggestion } from '$lib/training/domain/target-suggestion';
	import ActionForm from './ActionForm.svelte';
	import ConfirmForm from './ConfirmForm.svelte';
	import { setStateLabels } from './set-state-labels';
	import SetTargetEditor from './SetTargetEditor.svelte';
	import SetTargetFields from './SetTargetFields.svelte';
	import SuggestedTarget from './SuggestedTarget.svelte';

	const { t, set, exercise, muscleGroup } = useI18n();

	interface Props {
		entry: ExerciseView;
		isLast: boolean;
		/** Whether the Workout Prescription still accepts changes. */
		editable: boolean;
		/** Absent once the Training Session has started. */
		suggestion?: TargetSuggestion;
		/** For an exercise that has no set to start from. */
		setDefaults?: SetDefaults | null;
	}

	let { entry, isLast, editable, suggestion, setDefaults }: Props = $props();
	const headingId = $props.id();
	const name = $derived(exercise(entry.exercise.name));

	/** Most sets repeat the one before, so the next ones start from it. */
	const nextTarget = $derived.by(() => {
		const last = entry.sets.at(-1);
		return {
			setCount: last ? '1' : '3',
			reps: String(last?.reps ?? ''),
			weight: String(last?.weight ?? ''),
			weightUnit: (last ?? setDefaults)?.weightUnit ?? 'kg',
			restTimeSeconds: String((last ?? setDefaults)?.restSeconds ?? '')
		};
	});

	function notes({ result, restSeconds, ...target }: SetView) {
		return [
			result && t('Target {set}', { set: set(target) }),
			restSeconds && t('{seconds}s rest', { seconds: restSeconds })
		]
			.filter(Boolean)
			.join(' · ');
	}
</script>

<article class="surface overflow-hidden" aria-labelledby={headingId} tabindex="-1">
	<header>
		<div class="flex items-center gap-4">
			<span
				class="grid size-11 place-items-center rounded-xl bg-[#c8ff3d]/9 font-black text-[#c8ff3d]"
				>{String(entry.position).padStart(2, '0')}</span
			>
			<div>
				<h3 id={headingId} class="m-0 text-xl font-black tracking-tight text-white">
					{name}
				</h3>
				{#if entry.notes}<p class="mt-1 text-xs text-[#8da097]">{entry.notes}</p>{/if}
			</div>
		</div>
		<div class="flex flex-wrap items-center gap-2">
			{#if entry.exercise.muscleGroup}
				<span
					class="mr-1 rounded-full border border-[#3ee8cf]/20 bg-[#3ee8cf]/8 px-3 py-1.5 text-[0.65rem] font-extrabold uppercase tracking-[0.12em] text-[#3ee8cf]"
					>{muscleGroup(entry.exercise.muscleGroup)}</span
				>
			{/if}
			{#if editable}
				<ActionForm
					action="?/moveExercise"
					fields={{ workoutExerciseId: entry.id }}
					class="flex flex-wrap gap-1"
				>
					<button
						type="submit"
						name="order"
						value={entry.position - 1}
						disabled={entry.position === 1}
						class="move"
						aria-label={t('Move {exercise} up', { exercise: name })}>↑</button
					>
					<button
						type="submit"
						name="order"
						value={entry.position + 1}
						disabled={isLast}
						class="move"
						aria-label={t('Move {exercise} down', { exercise: name })}>↓</button
					>
				</ActionForm>
			{/if}
			{#if entry.capabilities.canRemove}
				<ConfirmForm
					action="?/removeExercise"
					fields={{ workoutExerciseId: entry.id }}
					question={t('Remove {exercise}?', { exercise: name })}
					consequence={t('All of its sets are removed from this workout too.')}
					confirmLabel={t('Remove exercise')}
					class="min-h-11 px-2 text-xs font-bold text-red-300 hover:text-red-200"
				>
					{t('Remove')}
				</ConfirmForm>
			{/if}
		</div>
	</header>

	<div class="p-5 sm:p-7">
		{#if editable && suggestion}
			<SuggestedTarget {entry} {suggestion} />
		{/if}
		{#if entry.sets.length > 0}
			<ol class="sets">
				{#each entry.sets as target (target.id)}
					<li>
						<span class="number"
							><span class="sr-only">{`${t('Set')} `}</span>{target.setNumber}</span
						>
						<p>
							<strong
								>{target.result ? t('Did {set}', { set: set(target.result) }) : set(target)}</strong
							>
							<small>{notes(target)}</small>
						</p>
						{#if target.state !== 'planned'}
							<span class={`state ${target.state}`}>{t(setStateLabels[target.state])}</span>
						{/if}
						{#if target.capabilities.canEdit}
							<SetTargetEditor {target} prescriptionExerciseId={entry.id} exerciseName={name} />
						{/if}
					</li>
				{/each}
			</ol>
		{:else}
			<p class="surface-soft m-0 p-4 text-center text-sm text-[#8da097]">
				{t('No sets yet. Say how many below.')}
			</p>
		{/if}

		{#if editable}
			<ActionForm
				action="?/addSet"
				fields={{ workoutExerciseId: entry.id, knownSetCount: entry.sets.length }}
				reset
				class="mt-5 grid grid-cols-2 items-start gap-3 rounded-xl border border-[#c8ff3d]/10 bg-[#c8ff3d]/[0.025] p-4 lg:grid-cols-6"
			>
				{#snippet children({ rejection })}
					<!-- A new set brings fresh fields, because a reset goes back to what was first rendered. -->
					{#key entry.sets.length}
						<SetTargetFields
							adding
							values={{ ...nextTarget, ...rejection?.values }}
							errors={rejection?.errors}
						/>
					{/key}
					<button type="submit" class="button-primary !min-h-11 self-end !py-2"
						>{t(entry.sets.length === 0 ? 'Add sets' : 'Add set')}</button
					>
				{/snippet}
			</ActionForm>
		{/if}
	</div>
</article>

<style>
	/* Clear of the site header when the page moves here. */
	article {
		scroll-margin-top: 6rem;
		outline: none;
	}
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		border-bottom: 1px solid rgba(255, 255, 255, 0.06);
		background: rgba(255, 255, 255, 0.018);
		padding: 1.25rem clamp(1.25rem, 4vw, 1.75rem);
	}
	.move {
		width: 2.75rem;
		height: 2.75rem;
		border: 1px solid rgba(255, 255, 255, 0.08);
		border-radius: 0.8rem;
		color: #becbc4;
		font-weight: 850;
	}
	.move:hover:not(:disabled) {
		border-color: rgba(200, 255, 61, 0.35);
		color: var(--lime);
	}
	.move:disabled {
		cursor: not-allowed;
		opacity: 0.35;
	}
	.sets {
		margin: 0;
		border: 1px solid rgba(255, 255, 255, 0.06);
		border-radius: 0.75rem;
		padding: 0;
		list-style: none;
		font-size: 0.875rem;
	}
	li {
		display: flex;
		min-height: 3.6rem;
		align-items: center;
		gap: 0.9rem;
		padding: 0.4rem 0.9rem;
	}
	li + li {
		border-top: 1px solid rgba(255, 255, 255, 0.05);
	}
	li p {
		flex: 1;
		margin: 0;
	}
	li small {
		display: block;
		color: #9fb0a7;
	}
	li small:empty {
		display: none;
	}
	.number {
		color: var(--lime);
		font-weight: 900;
	}
	.state {
		border-radius: 99px;
		background: rgba(255, 255, 255, 0.05);
		color: #8da097;
		padding: 0.3rem 0.65rem;
		font-size: 0.65rem;
		font-weight: 800;
		letter-spacing: 0.05em;
		text-transform: uppercase;
	}
	.state.completed {
		background: rgba(200, 255, 61, 0.08);
		color: var(--lime);
	}
	.state.active {
		background: rgba(62, 232, 207, 0.1);
		color: var(--aqua);
	}
	.state.skipped {
		background: rgba(255, 122, 69, 0.1);
		color: #ff9a70;
	}
</style>
