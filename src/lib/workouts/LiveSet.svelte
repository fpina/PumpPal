<script lang="ts">
	import type {
		ExerciseView,
		SetPreviousPerformance,
		SetView
	} from '$lib/training/application/read-models';
	import {
		formatConvertedLoad,
		formatSetPerformance,
		type PersonalBestKind,
		type SetPerformance,
		type WeightUnit
	} from '$lib/training/domain/set-performance';
	import type { TargetSuggestion } from '$lib/training/domain/target-suggestion';
	import { untrack } from 'svelte';
	import ActionForm from './ActionForm.svelte';
	import LiveSuggestion from './LiveSuggestion.svelte';
	import Stepper from './Stepper.svelte';

	interface SetInput {
		reps: number | null;
		weight: number | null;
		weightUnit: WeightUnit;
	}

	interface Props {
		target: SetView;
		/** Undefined when past results could not be loaded. */
		history: SetPreviousPerformance | undefined;
		/** The set to do now, which is the one that can be recorded. */
		isNext?: boolean;
		/** What to aim for in the exercise this set belongs to. */
		advice?: { entry: ExerciseView; suggestion: TargetSuggestion };
		/** Why the last submission for this set was refused, when its form is gone. */
		problem?: string;
	}

	let { target, history, isNext = false, advice, problem }: Props = $props();

	/** The smallest change that most gyms have plates for, one on each side. */
	const LOAD_STEP = { kg: 2.5, lb: 5 };
	const DOUBLE_TAP_MS = 1_000;

	const personalBestLabels: Record<PersonalBestKind, string> = {
		load: 'New best load',
		reps: 'New best reps',
		estimated_max: 'New best est. max'
	};

	const targetText = $derived(formatSetPerformance(target));
	const resultText = $derived(target.result && formatSetPerformance(target.result));
	const previous = $derived(history?.previous ?? null);
	const convertedLoad = $derived(
		previous && formatConvertedLoad(previous, (target.result ?? target).weightUnit)
	);

	/** What the Athlete changed. A refresh of the page must not undo it. */
	let edited = $state<SetInput | null>(null);
	const actual = $derived(edited ?? asInput(target));
	const actualText = $derived(
		actual.reps === null ? '' : ` · ${formatSetPerformance({ ...actual, reps: actual.reps })}`
	);
	const matchesPrevious = $derived.by(() => {
		if (!previous) return true;
		const { reps, weight, weightUnit } = asInput(previous);
		return (
			reps === actual.reps &&
			weight === actual.weight &&
			(weight === null || weightUnit === actual.weightUnit)
		);
	});

	let element: HTMLElement;
	/** True just after this set's turn came, when a tap was probably meant for the set before. */
	let settling = $state(false);
	let wasNext = untrack(() => isNext);
	$effect(() => {
		const turnCame = isNext && !wasNext;
		wasNext = isNext;
		if (!turnCame) return;
		element.scrollIntoView?.({ block: 'nearest' });
		settling = true;
		const timeout = setTimeout(() => (settling = false), DOUBLE_TAP_MS);
		return () => clearTimeout(timeout);
	});

	function asInput({ reps, weight, weightUnit }: SetPerformance): SetInput {
		return { reps, weight, weightUnit };
	}

	function edit(change: Partial<SetInput>) {
		edited = { ...actual, ...change };
	}
</script>

<article class={['live-set', `status-${target.state}`, { next: isNext }]} bind:this={element}>
	<div class="set-summary">
		<span class="set-number"
			>{target.setNumber}<span class="sr-only">, {isNext ? 'next' : target.state}</span></span
		>
		<div class="last-time">
			<span>Last time</span>
			{#if previous}
				<strong>{formatSetPerformance(previous)}</strong>
				{#if convertedLoad}<small>{convertedLoad}</small>{/if}
			{:else}
				<strong class="no-history">{history ? 'No result' : '—'}</strong>
			{/if}
		</div>
		<div>
			{#if resultText}
				<span>Set Result</span>
				<strong>{resultText}</strong>
				{#if resultText !== targetText}<small>Target {targetText}</small>{/if}
			{:else}
				<span>Set Target</span>
				<strong>{targetText}</strong>
				<small>{target.restSeconds ? `${target.restSeconds}s rest` : 'No rest'}</small>
			{/if}
		</div>
	</div>

	{#if target.state === 'skipped' || history?.comparison || history?.personalBest || target.capabilities.canUndo}
		<div class="set-feedback">
			{#if target.state === 'skipped'}<span>Skipped</span>{/if}
			{#if history?.comparison}
				<span class={`comparison-${history.comparison.direction}`}>{history.comparison.label}</span>
			{/if}
			{#if history?.personalBest}
				<span class="personal-best">{personalBestLabels[history.personalBest]}</span>
			{/if}
			{#if target.capabilities.canUndo}
				<ActionForm action="?/undoSetResult" fields={{ setId: target.id }} class="undo">
					<button
						type="submit"
						class="button-ghost"
						aria-label={`Undo set ${target.setNumber}, ${resultText}`}>Undo</button
					>
				</ActionForm>
			{/if}
		</div>
	{/if}

	{#if problem}<p class="field-error" role="alert">{problem}</p>{/if}

	{#if isNext && target.capabilities.canComplete}
		{#if advice}
			<LiveSuggestion {...advice} {target} disabled={settling} onaccept={() => (edited = null)} />
		{/if}
		{#if previous && !matchesPrevious}
			<button type="button" class="use-previous" onclick={() => (edited = asInput(previous))}
				>Use last time: {formatSetPerformance(previous)}</button
			>
		{/if}
		<ActionForm action="?/recordSetResult" fields={{ setId: target.id }} class="actual-form">
			<Stepper
				label="Reps"
				name="reps"
				step={1}
				unit="rep"
				required
				bind:value={() => actual.reps, (reps) => edit({ reps })}
			/>
			<Stepper
				label="Load"
				name="weight"
				step={LOAD_STEP[actual.weightUnit]}
				unit={actual.weightUnit}
				decimals
				bind:value={() => actual.weight, (weight) => edit({ weight })}
			/>
			<select
				name="weightUnit"
				aria-label="Unit"
				bind:value={() => actual.weightUnit, (weightUnit) => edit({ weightUnit })}
				><option value="kg">kg</option><option value="lb">lb</option></select
			>
			<button type="submit" class="button-primary" disabled={settling}>Done{actualText}</button>
		</ActionForm>
	{/if}

	{#if (target.capabilities.canActivate && !isNext) || target.capabilities.canSkip}
		<div class="set-actions">
			{#if target.capabilities.canActivate && !isNext}
				<ActionForm action="?/activateSetTarget" fields={{ setId: target.id }}>
					<button type="submit" class="activate button-secondary"
						>{target.state === 'skipped' ? 'Restore & start' : 'Activate Set Target'}</button
					>
				</ActionForm>
			{/if}
			{#if target.capabilities.canSkip}
				<ActionForm action="?/skipSetTarget" fields={{ setId: target.id }}>
					<button type="submit" class="button-ghost">Skip Set Target</button>
				</ActionForm>
			{/if}
		</div>
	{/if}
</article>

<style>
	.live-set {
		/* Room for the site header with the rest card, and for the finish button. */
		scroll-margin: 11.5rem 0 6rem;
		border: 1px solid rgba(255, 255, 255, 0.07);
		border-radius: 1rem;
		background: rgba(255, 255, 255, 0.025);
		padding: 0.8rem;
	}
	.set-summary {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) minmax(0, 1fr);
		align-items: start;
		gap: 0.75rem;
	}
	.set-number {
		display: grid;
		width: 2.2rem;
		height: 2.2rem;
		place-items: center;
		border-radius: 50%;
		background: #18251f;
		font-weight: 950;
	}
	.set-summary div > * {
		display: block;
	}
	.set-summary div > span,
	.set-summary small {
		color: #9fb0a7;
		font-size: 0.75rem;
	}
	.set-summary div > span {
		font-weight: 700;
	}
	.set-summary strong {
		font-size: 1.05rem;
		font-variant-numeric: tabular-nums;
	}
	.set-summary .last-time > span {
		color: #3ee8cf;
	}
	.set-summary .no-history {
		color: #9fb0a7;
	}
	.set-feedback {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5rem;
		margin: 0.6rem 0 0 2.95rem;
	}
	.set-feedback span {
		border-radius: 0.5rem;
		background: rgba(255, 255, 255, 0.08);
		padding: 0.3rem 0.55rem;
		color: #d3ddd8;
		font-size: 0.8rem;
		font-weight: 800;
	}
	.set-feedback :global(.undo) {
		margin-left: auto;
	}
	.set-feedback .comparison-up {
		background: rgba(200, 255, 61, 0.12);
		color: #c8ff3d;
	}
	.set-feedback .comparison-down {
		background: rgba(255, 122, 69, 0.12);
		color: #ff9a70;
	}
	.set-feedback .personal-best {
		background: #c8ff3d;
		color: #07100c;
	}
	.next {
		border-color: rgba(200, 255, 61, 0.45);
		background: rgba(200, 255, 61, 0.045);
	}
	.next .set-number {
		background: #c8ff3d;
		color: #07100c;
	}
	.status-completed {
		border-color: rgba(62, 232, 207, 0.17);
	}
	.status-skipped .set-summary {
		opacity: 0.65;
	}
	.live-set :global(.actual-form) {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 4.2rem;
		gap: 0.5rem;
		margin-top: 0.9rem;
	}
	.live-set :global(.actual-form > div) {
		grid-column: 1;
	}
	select {
		min-height: 3rem;
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 0.7rem;
		background: #07100c;
		color: white;
		padding: 0.5rem;
		/* Below 1rem, iOS zooms the page when a field is focused. */
		font-size: 1rem;
		font-weight: 750;
	}
	button[type='submit'].button-primary {
		grid-column: 1 / -1;
		min-height: 3.5rem;
		font-size: 1.05rem;
		font-variant-numeric: tabular-nums;
		touch-action: manipulation;
	}
	.set-actions {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 0.5rem;
		margin-top: 0.8rem;
	}
	.activate {
		width: 100%;
	}
	.use-previous {
		width: 100%;
		min-height: 2.75rem;
		margin-top: 0.9rem;
		border: 1px solid rgba(62, 232, 207, 0.38);
		border-radius: 0.8rem;
		background: rgba(62, 232, 207, 0.08);
		color: var(--aqua);
		font-size: 0.85rem;
		font-weight: 800;
	}
	@media (max-width: 540px) {
		.set-actions button {
			min-height: 3.25rem;
		}
	}
	@media (max-width: 360px) {
		.live-set :global(.actual-form) {
			grid-template-columns: minmax(0, 1fr) 3.3rem;
			gap: 0.4rem;
		}
		select {
			padding-inline: 0.25rem;
		}
		.set-summary {
			gap: 0.5rem;
		}
		.set-summary strong {
			font-size: 0.9rem;
		}
	}
</style>
