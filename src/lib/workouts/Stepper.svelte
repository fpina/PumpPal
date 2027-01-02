<script lang="ts">
	import { useI18n } from '$lib/i18n';

	const { t } = useI18n();
	interface Props {
		label: string;
		name: string;
		/** Null when the field is empty. */
		value: number | null;
		step: number;
		/** What one step counts, for screen readers. */
		unit: string;
		decimals?: boolean;
		required?: boolean;
	}

	let {
		label,
		name,
		value = $bindable(),
		step,
		unit,
		decimals = false,
		required = false
	}: Props = $props();
	const id = $props.id();

	function change(by: number) {
		value = Math.max(0, Math.round(((value ?? 0) + by) * 100) / 100);
	}
</script>

<!--
@component
A number that can be nudged with a thumb or typed.
-->
<div>
	<label for={id}>{label}</label>
	<button
		type="button"
		aria-label={t('{step} {unit} less', { step, unit })}
		disabled={!value}
		onclick={() => change(-step)}>−</button
	>
	<input
		{id}
		{name}
		type="number"
		inputmode={decimals ? 'decimal' : 'numeric'}
		min="0"
		step={decimals ? '0.01' : '1'}
		{required}
		bind:value
	/>
	<button
		type="button"
		aria-label={t('{step} {unit} more', { step, unit })}
		onclick={() => change(step)}>+</button
	>
</div>

<style>
	div {
		display: grid;
		grid-template-columns: 2.4rem 3rem minmax(0, 1fr) 3rem;
		align-items: center;
		gap: 0.4rem;
	}
	label {
		color: #9fb0a7;
		font-size: 0.75rem;
		font-weight: 800;
	}
	button,
	input {
		min-height: 3rem;
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 0.7rem;
		color: white;
		font-weight: 800;
	}
	button {
		background: rgba(255, 255, 255, 0.06);
		font-size: 1.4rem;
		line-height: 1;
		/* Quick taps must count instead of zooming the page. */
		touch-action: manipulation;
	}
	button:hover:not(:disabled) {
		border-color: rgba(200, 255, 61, 0.35);
	}
	button:disabled {
		opacity: 0.35;
	}
	input {
		width: 100%;
		background: #07100c;
		padding: 0.5rem 0.25rem;
		/* Below 1rem, iOS zooms the page when a field is focused. */
		font-size: 1.15rem;
		font-variant-numeric: tabular-nums;
		text-align: center;
		appearance: textfield;
	}
	input::-webkit-inner-spin-button,
	input::-webkit-outer-spin-button {
		margin: 0;
		appearance: none;
	}
	@media (max-width: 360px) {
		div {
			grid-template-columns: 2.1rem 2.75rem minmax(0, 1fr) 2.75rem;
			gap: 0.2rem;
		}
		input {
			padding-inline: 0;
			font-size: 1rem;
		}
	}
</style>
