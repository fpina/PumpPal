<script lang="ts">
	import { useI18n, type Text } from '$lib/i18n';
	import type {
		ExerciseView,
		SetPreviousPerformance,
		SetView
	} from '$lib/training/application/read-models';
	import {
		convertedLoad,
		isSamePerformance,
		type PersonalBestKind,
		type SetPerformance,
		type WeightUnit
	} from '$lib/training/domain/set-performance';
	import type { TargetSuggestion } from '$lib/training/domain/target-suggestion';
	import { untrack } from 'svelte';
	import ActionForm from './ActionForm.svelte';
	import { comparisonLabel } from './explanations';
	import { setStateLabels } from './set-state-labels';
	import LiveSuggestion from './LiveSuggestion.svelte';
	import Stepper from './Stepper.svelte';

	const { t, set } = useI18n();

	interface SetInput {
		reps: number | null;
		weight: number | null;
		weightUnit: WeightUnit;
	}

	interface Props {
		target: SetView;
		/** Undefined when past results could not be loaded. */
		history: SetPreviousPerformance | undefined;
		/** The set to do now. It is open and can be recorded; every other set takes one line. */
		isNext?: boolean;
		/** True just after the set to do changed, when a tap was probably meant for the one before. */
		settling?: boolean;
		/** What to aim for in the exercise this set belongs to. */
		advice?: { entry: ExerciseView; suggestion: TargetSuggestion };
		/** Why the last submission for this set was refused, when its form is gone. */
		problem?: Text;
	}

	let { target, history, isNext = false, settling = false, advice, problem }: Props = $props();

	/** The smallest change that most gyms have plates for, one on each side. */
	const LOAD_STEP = { kg: 2.5, lb: 5 };

	const personalBestLabels: Record<PersonalBestKind, Text> = {
		load: 'New best load',
		reps: 'New best reps',
		estimated_max: 'New best est. max'
	};

	const targetText = $derived(set(target));
	const resultText = $derived(target.result && set(target.result));
	const previous = $derived(history?.previous ?? null);
	const converted = $derived(previous && convertedLoad(previous, target.weightUnit));

	/** What the Athlete changed. A refresh of the page must not undo it. */
	let edited = $state<SetInput | null>(null);
	const actual = $derived(edited ?? asInput(target));
	const doneText = $derived(
		actual.reps === null
			? t('Done')
			: t('Done · {set}', { set: set({ ...actual, reps: actual.reps }) })
	);
	const matchesPrevious = $derived(!previous || isSamePerformance(actual, previous));

	let element: HTMLElement;
	let wasNext = untrack(() => isNext);
	$effect(() => {
		if (isNext && !wasNext) element.scrollIntoView?.({ block: 'nearest' });
		wasNext = isNext;
	});

	function asInput({ reps, weight, weightUnit }: SetPerformance): SetInput {
		return { reps, weight, weightUnit };
	}

	function edit(change: Partial<SetInput>) {
		edited = { ...actual, ...change };
	}
</script>

{#snippet setNumber()}
	<span class="sr-only"
		>{isNext
			? t('Set {number}, next', { number: target.setNumber })
			: t('Set {number}, {state}', {
					number: target.setNumber,
					state: t(setStateLabels[target.state])
				})}</span
	>
	<span class="set-number" aria-hidden="true">{target.setNumber}</span>
{/snippet}

<article class={['live-set', `status-${target.state}`, { next: isNext }]} bind:this={element}>
	{#if isNext}
		<div class="set-summary">
			{@render setNumber()}
			<div class="last-time">
				<span>{t('Last time')}</span>
				{#if previous}
					<strong>{set(previous)}</strong>
					{#if converted !== null}
						<small
							>{t('about {weight} {unit}', { weight: converted, unit: target.weightUnit })}</small
						>
					{/if}
				{:else}
					<strong class="no-history">{history ? t('No result') : '—'}</strong>
				{/if}
			</div>
			<div>
				<span>{t('Target')}</span>
				<strong>{targetText}</strong>
				<small
					>{target.restSeconds
						? t('{seconds}s rest', { seconds: target.restSeconds })
						: t('No rest')}</small
				>
			</div>
		</div>
	{:else if target.capabilities.canActivate}
		<ActionForm action="?/activateSetTarget" fields={{ setId: target.id }}>
			<button type="submit" class="set-line" disabled={settling}>
				{@render setNumber()}
				<strong>{targetText}</strong>
				{#if target.state === 'skipped'}<small>{t('Skipped')}</small>{/if}
				<span class="do-now">{t(target.state === 'skipped' ? 'Restore' : 'Do now')}</span>
			</button>
		</ActionForm>
	{:else}
		<div class="set-line">
			{@render setNumber()}
			<strong>{resultText ?? targetText}</strong>
			{#if resultText && resultText !== targetText}<small
					>{t('Target {set}', { set: targetText })}</small
				>{/if}
			{#if history?.comparison}
				<span class={`chip comparison-${history.comparison.direction}`}
					>{t(comparisonLabel(history.comparison))}</span
				>
			{/if}
			{#if history?.personalBest}
				<span class="chip personal-best">{t(personalBestLabels[history.personalBest])}</span>
			{/if}
			{#if target.capabilities.canUndo}
				<ActionForm action="?/undoSetResult" fields={{ setId: target.id }} class="undo">
					<button
						type="submit"
						class="button-ghost"
						disabled={settling}
						aria-label={t('Undo set {number}, {set}', {
							number: target.setNumber,
							set: resultText ?? ''
						})}>{t('Undo')}</button
					>
				</ActionForm>
			{/if}
		</div>
	{/if}

	{#if problem}<p class="field-error" role="alert">{t(problem)}</p>{/if}

	{#if isNext && target.capabilities.canComplete}
		{#if advice}
			<LiveSuggestion {...advice} {target} disabled={settling} onaccept={() => (edited = null)} />
		{/if}
		{#if previous && !matchesPrevious}
			<button type="button" class="use-previous" onclick={() => (edited = asInput(previous))}
				>{t('Use last time: {set}', { set: set(previous) })}</button
			>
		{/if}
		<ActionForm action="?/recordSetResult" fields={{ setId: target.id }} class="actual-form">
			<Stepper
				label={t('Reps')}
				name="reps"
				step={1}
				unit={t('rep')}
				required
				bind:value={() => actual.reps, (reps) => edit({ reps })}
			/>
			<Stepper
				label={t('Load')}
				name="weight"
				step={LOAD_STEP[actual.weightUnit]}
				unit={actual.weightUnit}
				decimals
				bind:value={() => actual.weight, (weight) => edit({ weight })}
			/>
			<select
				name="weightUnit"
				aria-label={t('Unit')}
				bind:value={() => actual.weightUnit, (weightUnit) => edit({ weightUnit })}
				><option value="kg">kg</option><option value="lb">lb</option></select
			>
			<button type="submit" class="button-primary" disabled={settling}>{doneText}</button>
		</ActionForm>
	{/if}

	{#if isNext && target.capabilities.canSkip}
		<ActionForm action="?/skipSetTarget" fields={{ setId: target.id }} class="skip">
			<button type="submit" class="button-ghost" disabled={settling}>{t('Skip set')}</button>
		</ActionForm>
	{/if}
</article>

<style>
	.live-set {
		/* Room for the site header with the rest card, and for the finish button. */
		scroll-margin: 11.5rem 0 6rem;
		border: 1px solid rgba(255, 255, 255, 0.07);
		border-radius: 1rem;
		background: rgba(255, 255, 255, 0.025);
		padding: 0.35rem 0.8rem;
	}
	.set-line {
		display: flex;
		width: 100%;
		min-height: 2.75rem;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.35rem 0.6rem;
		color: inherit;
		text-align: left;
		font-variant-numeric: tabular-nums;
	}
	button.set-line {
		cursor: pointer;
		touch-action: manipulation;
	}
	.set-line small {
		color: #9fb0a7;
		font-size: 0.75rem;
	}
	.do-now {
		margin-left: auto;
		color: var(--aqua);
		font-size: 0.8rem;
		font-weight: 750;
	}
	.set-line :global(.undo) {
		margin-left: auto;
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
		flex: none;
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
	.chip {
		border-radius: 0.5rem;
		background: rgba(255, 255, 255, 0.08);
		padding: 0.25rem 0.5rem;
		color: #d3ddd8;
		font-size: 0.75rem;
		font-weight: 800;
	}
	.chip.comparison-up {
		background: rgba(200, 255, 61, 0.12);
		color: #c8ff3d;
	}
	.chip.comparison-down {
		background: rgba(255, 122, 69, 0.12);
		color: #ff9a70;
	}
	.chip.personal-best {
		background: #c8ff3d;
		color: #07100c;
	}
	.next {
		padding: 0.8rem;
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
	.status-skipped .set-line strong {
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
	.live-set :global(.skip) {
		margin-top: 0.8rem;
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
		.live-set :global(.skip button) {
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
