<script lang="ts">
	import { enhance } from '$app/forms';
	import type { ExerciseView } from '$lib/training/application/read-models';
	import type { SetPerformance } from '$lib/training/domain/set-performance';
	import type { TargetSuggestion } from '$lib/training/domain/target-suggestion';
	import ConfirmForm from './ConfirmForm.svelte';
	import { rejectionOf, type FormFeedback } from './form-feedback';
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
		feedback: FormFeedback;
	}

	let { entry, isLast, editable, suggestion, feedback }: Props = $props();
	const headingId = $props.id();

	const stateLabels = {
		planned: 'Planned',
		active: 'Active',
		completed: 'Complete',
		skipped: 'Skipped'
	};

	const rejection = $derived(
		rejectionOf(
			feedback,
			'addSet',
			({ workoutExerciseId }) => workoutExerciseId === String(entry.id)
		)
	);
	/** Most sets repeat the one before, so the next one starts from it. */
	const nextTarget = $derived.by(() => {
		const last = entry.sets.at(-1);
		return {
			setNumber: String(entry.sets.length + 1),
			reps: String(last?.reps ?? ''),
			weight: String(last?.weight ?? ''),
			weightUnit: last?.weightUnit ?? 'kg',
			restTimeSeconds: String(last?.restSeconds ?? '')
		};
	});

	function describe({ reps, weight, weightUnit }: SetPerformance) {
		return `${reps} reps · ${weight === null ? 'Bodyweight' : `${weight} ${weightUnit}`}`;
	}
</script>

<article class="surface overflow-hidden" aria-labelledby={headingId}>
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
				<form method="POST" action="?/moveExercise" use:enhance class="flex gap-1">
					<input type="hidden" name="workoutExerciseId" value={entry.id} />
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
				</form>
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
			<SuggestedTarget {entry} {suggestion} {feedback} />
		{/if}
		{#if entry.sets.length > 0}
			<div class="overflow-x-auto rounded-xl border border-white/6">
				<table>
					<thead>
						<tr>
							<th>Set</th><th>Set Target</th><th>Set Result</th><th>Rest</th><th>Status</th>
							<th>Actions</th>
						</tr>
					</thead>
					<tbody>
						{#each entry.sets as target (target.id)}
							<tr>
								<td class="font-black text-[#c8ff3d]">#{target.setNumber}</td>
								<td class="font-bold text-white">Set Target: {describe(target)}</td>
								<td class="text-[#b1c0b8]"
									>Set Result: {target.result ? describe(target.result) : '—'}</td
								>
								<td class="text-[#8da097]">{target.restSeconds ? `${target.restSeconds}s` : '—'}</td
								>
								<td><span class={`state ${target.state}`}>{stateLabels[target.state]}</span></td>
								<td>
									{#if target.capabilities.canEdit}
										<SetTargetEditor
											{target}
											prescriptionExerciseId={entry.id}
											exerciseName={entry.exercise.name}
											{feedback}
										/>
									{:else}<span class="text-xs text-[#8da097]">Locked</span>{/if}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		{:else}
			<p class="surface-soft m-0 p-4 text-center text-sm text-[#8da097]">
				No sets logged. Make the first one count.
			</p>
		{/if}

		{#if editable}
			<form
				method="POST"
				action="?/addSet"
				use:enhance
				class="mt-5 grid grid-cols-2 items-start gap-3 rounded-xl border border-[#c8ff3d]/10 bg-[#c8ff3d]/[0.025] p-4 lg:grid-cols-6"
			>
				<input type="hidden" name="workoutExerciseId" value={entry.id} />
				<!-- A new set brings fresh fields: `enhance` resets a form to what it first rendered. -->
				{#key entry.sets.length}
					<SetTargetFields values={rejection?.values ?? nextTarget} errors={rejection?.errors} />
				{/key}
				<button type="submit" class="button-primary !min-h-11 self-end !py-2">Add set</button>
			</form>
		{/if}
	</div>
</article>

<style>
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
	table {
		width: 100%;
		min-width: 560px;
		border-collapse: collapse;
		text-align: left;
		font-size: 0.875rem;
	}
	thead {
		background: rgba(255, 255, 255, 0.025);
		color: #8da097;
		font-size: 0.64rem;
		letter-spacing: 0.13em;
		text-transform: uppercase;
	}
	th {
		padding: 0.75rem 1rem;
		font-weight: 800;
	}
	td {
		padding: 0.5rem 1rem;
	}
	tbody tr {
		border-top: 1px solid rgba(255, 255, 255, 0.05);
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
