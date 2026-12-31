<script lang="ts">
	import type { ExerciseView, SetDefaults } from '$lib/training/application/read-models';
	import type { SetPerformance } from '$lib/training/domain/set-performance';
	import type { TargetSuggestion } from '$lib/training/domain/target-suggestion';
	import ActionForm from './ActionForm.svelte';
	import ConfirmForm from './ConfirmForm.svelte';
	import SetTargetEditor from './SetTargetEditor.svelte';
	import SetTargetFields from './SetTargetFields.svelte';
	import SuggestedTarget from './SuggestedTarget.svelte';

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

	const stateLabels = {
		planned: 'Planned',
		active: 'Active',
		completed: 'Complete',
		skipped: 'Skipped'
	};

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

	function describe({ reps, weight, weightUnit }: SetPerformance) {
		return `${reps} reps · ${weight === null ? 'Bodyweight' : `${weight} ${weightUnit}`}`;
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
					{entry.exercise.name}
				</h3>
				{#if entry.notes}<p class="mt-1 text-xs text-[#8da097]">{entry.notes}</p>{/if}
			</div>
		</div>
		<div class="flex flex-wrap items-center gap-2">
			{#if entry.exercise.muscleGroup}
				<span
					class="mr-1 rounded-full border border-[#3ee8cf]/20 bg-[#3ee8cf]/8 px-3 py-1.5 text-[0.65rem] font-extrabold uppercase tracking-[0.12em] text-[#3ee8cf]"
					>{entry.exercise.muscleGroup}</span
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
						aria-label={`Move ${entry.exercise.name} up`}>↑</button
					>
					<button
						type="submit"
						name="order"
						value={entry.position + 1}
						disabled={isLast}
						class="move"
						aria-label={`Move ${entry.exercise.name} down`}>↓</button
					>
				</ActionForm>
			{/if}
			{#if entry.capabilities.canRemove}
				<ConfirmForm
					action="?/removeExercise"
					fields={{ workoutExerciseId: entry.id }}
					question={`Remove ${entry.exercise.name}?`}
					consequence="All of its sets are removed from this workout too."
					confirmLabel="Remove exercise"
					class="min-h-11 px-2 text-xs font-bold text-red-300 hover:text-red-200"
				>
					Remove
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
						<span class="number"><span class="sr-only">Set </span>{target.setNumber}</span>
						<p class="target">Set Target: {describe(target)}</p>
						<p class="result">Set Result: {target.result ? describe(target.result) : '—'}</p>
						<p class="rest">{target.restSeconds ? `${target.restSeconds}s rest` : 'No rest'}</p>
						<span class={`state ${target.state}`}>{stateLabels[target.state]}</span>
						<div class="edit">
							{#if target.capabilities.canEdit}
								<SetTargetEditor
									{target}
									prescriptionExerciseId={entry.id}
									exerciseName={entry.exercise.name}
								/>
							{:else}<span class="text-xs text-[#8da097]">Locked</span>{/if}
						</div>
					</li>
				{/each}
			</ol>
		{:else}
			<p class="surface-soft m-0 p-4 text-center text-sm text-[#8da097]">
				No sets yet. Say how many below.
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
						>{entry.sets.length === 0 ? 'Add sets' : 'Add set'}</button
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
	/* On a phone: target above result, state above rest, and editing always in reach. */
	li {
		display: grid;
		grid-template:
			'number target edit' auto
			'number result edit' auto
			'number state rest' auto / auto 1fr auto;
		align-items: center;
		gap: 0.2rem 0.9rem;
		padding: 0.7rem 0.9rem;
	}
	li + li {
		border-top: 1px solid rgba(255, 255, 255, 0.05);
	}
	li p {
		margin: 0;
	}
	.number {
		grid-area: number;
		color: var(--lime);
		font-weight: 900;
	}
	.target {
		grid-area: target;
		font-weight: 700;
	}
	.result {
		grid-area: result;
		color: #b1c0b8;
	}
	.rest {
		grid-area: rest;
		color: #9fb0a7;
		text-align: right;
	}
	.edit {
		grid-area: edit;
		text-align: right;
	}
	.state {
		grid-area: state;
		justify-self: start;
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
	@media (min-width: 768px) {
		li {
			grid-template: 'number target result rest state edit' auto / 1.5rem 1.3fr 1.3fr 5.5rem 6rem 4rem;
			padding-block: 0.4rem;
		}
	}
</style>
