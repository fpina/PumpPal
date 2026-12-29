<script lang="ts">
	import { enhance } from '$app/forms';
	import type { SetPreviousPerformance, SetView } from '$lib/training/application/read-models';
	import {
		formatConvertedLoad,
		formatSetPerformance,
		type PersonalBestKind,
		type SetPerformance,
		type WeightUnit
	} from '$lib/training/domain/set-performance';
	import { untrack } from 'svelte';

	interface Props {
		target: SetView;
		/** Undefined when past results could not be loaded. */
		history: SetPreviousPerformance | undefined;
	}

	let { target, history }: Props = $props();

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

	/** What the form holds. It starts as the Set Target; later refreshes must not undo typing. */
	let actual = $state(untrack(() => asInput(target)));
	const matchesPrevious = $derived.by(() => {
		if (!previous) return true;
		const { reps, weight, weightUnit } = asInput(previous);
		return (
			reps === actual.reps &&
			weight === actual.weight &&
			(weight === null || weightUnit === actual.weightUnit)
		);
	});

	function asInput({ reps, weight, weightUnit }: SetPerformance): {
		reps: number | null;
		weight: number | null;
		weightUnit: WeightUnit;
	} {
		return { reps, weight, weightUnit };
	}
</script>

<article class={`live-set status-${target.state}`}>
	<div class="set-summary">
		<span class="set-number">{target.setNumber}<span class="sr-only">, {target.state}</span></span>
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
				<small>{target.restSeconds ?? 0}s rest</small>
			{/if}
		</div>
	</div>

	{#if target.state === 'skipped' || history?.comparison || history?.personalBest}
		<div class="set-feedback">
			{#if target.state === 'skipped'}<span>Skipped</span>{/if}
			{#if history?.comparison}
				<span class={`comparison-${history.comparison.direction}`}>{history.comparison.label}</span>
			{/if}
			{#if history?.personalBest}
				<span class="personal-best">{personalBestLabels[history.personalBest]}</span>
			{/if}
		</div>
	{/if}

	{#if target.capabilities.canComplete}
		{#if previous && !matchesPrevious}
			<button type="button" class="use-previous" onclick={() => (actual = asInput(previous))}
				>Use last time: {formatSetPerformance(previous)}</button
			>
		{/if}
		<form
			method="POST"
			action="?/recordSetResult"
			use:enhance={() =>
				({ update }) =>
					update({ reset: false })}
			class="actual-form"
		>
			<input type="hidden" name="setId" value={target.id} />
			<label
				>Reps<input
					name="reps"
					type="number"
					inputmode="numeric"
					min="0"
					bind:value={() => actual.reps, (reps) => (actual = { ...actual, reps })}
					required
				/></label
			>
			<label
				>Load<input
					name="weight"
					type="number"
					inputmode="decimal"
					min="0"
					step="0.01"
					bind:value={() => actual.weight, (weight) => (actual = { ...actual, weight })}
				/></label
			>
			<label
				>Unit<select
					name="weightUnit"
					bind:value={() => actual.weightUnit, (weightUnit) => (actual = { ...actual, weightUnit })}
					><option value="kg">kg</option><option value="lb">lb</option></select
				></label
			>
			<button type="submit" class="button-primary">Record Set Result</button>
		</form>
	{/if}

	{#if target.capabilities.canActivate || target.capabilities.canSkip}
		<div class="set-actions">
			{#if target.capabilities.canActivate}
				<form method="POST" action="?/activateSetTarget" use:enhance>
					<input type="hidden" name="setId" value={target.id} />
					<button type="submit" class="button-primary"
						>{target.state === 'skipped' ? 'Restore & start' : 'Activate Set Target'}</button
					>
				</form>
			{/if}
			{#if target.capabilities.canSkip}
				<form method="POST" action="?/skipSetTarget" use:enhance>
					<input type="hidden" name="setId" value={target.id} />
					<button type="submit" class="button-ghost">Skip Set Target</button>
				</form>
			{/if}
		</div>
	{/if}
</article>

<style>
	.live-set {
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
	.status-active {
		border-color: rgba(200, 255, 61, 0.45);
		background: rgba(200, 255, 61, 0.045);
	}
	.status-active .set-number {
		background: #c8ff3d;
		color: #07100c;
	}
	.status-completed {
		border-color: rgba(62, 232, 207, 0.17);
	}
	.status-skipped .set-summary {
		opacity: 0.65;
	}
	.actual-form {
		display: grid;
		grid-template-columns: 1fr 1fr 0.7fr;
		gap: 0.55rem;
		margin-top: 0.9rem;
	}
	.actual-form label {
		color: #9aaca3;
		font-size: 0.62rem;
		font-weight: 850;
		letter-spacing: 0.07em;
		text-transform: uppercase;
	}
	.actual-form input,
	.actual-form select {
		width: 100%;
		min-height: 2.8rem;
		margin-top: 0.35rem;
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 0.7rem;
		background: #07100c;
		color: white;
		padding: 0.65rem;
		/* Below 1rem, iOS zooms the page when a field is focused. */
		font-size: 1rem;
		font-weight: 750;
		letter-spacing: normal;
	}
	.actual-form button {
		grid-column: 1/-1;
		min-height: 3.4rem;
	}
	.set-actions {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 0.5rem;
		margin-top: 0.8rem;
	}
	.set-actions form:first-child button {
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
		.actual-form {
			grid-template-columns: 1fr 1fr;
		}
		.actual-form label:last-of-type {
			grid-column: 1/-1;
		}
		.set-actions button {
			min-height: 3.25rem;
		}
	}
	@media (max-width: 360px) {
		.set-summary {
			gap: 0.5rem;
		}
		.set-summary strong {
			font-size: 0.9rem;
		}
	}
</style>
