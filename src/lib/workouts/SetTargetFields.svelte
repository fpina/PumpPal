<script lang="ts">
	interface Props {
		/** Text values, so a rejected submission can be shown exactly as it was typed. */
		values: Record<string, string | undefined>;
		errors?: Record<string, string[] | undefined>;
	}

	let { values, errors = {} }: Props = $props();
	const id = $props.id();

	const fields = [
		{ name: 'setNumber', label: 'Set', min: 1, required: true, mode: 'numeric' },
		{ name: 'reps', label: 'Reps', min: 0, required: true, mode: 'numeric', placeholder: '8' },
		{ name: 'weight', label: 'Weight', min: 0, step: '0.01', mode: 'decimal', placeholder: '60' },
		{ name: 'weightUnit', label: 'Unit' },
		{ name: 'restTimeSeconds', label: 'Rest (sec)', min: 0, mode: 'numeric', placeholder: '90' }
	] as const;
</script>

{#each fields as field (field.name)}
	{@const error = errors[field.name]?.[0]}
	{@const errorId = `${id}-${field.name}-error`}
	<div>
		<label class="field-label" for={`${id}-${field.name}`}>{field.label}</label>
		{#if field.name === 'weightUnit'}
			<select
				id={`${id}-weightUnit`}
				name="weightUnit"
				value={values.weightUnit ?? 'kg'}
				class="field-control !min-h-11 !px-3 !py-2"
			>
				<option value="kg">kg</option>
				<option value="lb">lb</option>
			</select>
		{:else}
			<input
				id={`${id}-${field.name}`}
				type="number"
				name={field.name}
				min={field.min}
				step={'step' in field ? field.step : 1}
				inputmode={field.mode}
				required={'required' in field}
				placeholder={'placeholder' in field ? field.placeholder : undefined}
				value={values[field.name] ?? ''}
				aria-invalid={error ? 'true' : undefined}
				aria-describedby={error ? errorId : undefined}
				class="field-control !min-h-11 !px-3 !py-2"
			/>
		{/if}
		{#if error}<p id={errorId} class="field-error">{error}</p>{/if}
	</div>
{/each}
