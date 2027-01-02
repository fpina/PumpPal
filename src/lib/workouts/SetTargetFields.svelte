<script lang="ts">
	import { useI18n, type Text } from '$lib/i18n';

	const { t } = useI18n();
	interface Props {
		/** Text values, so a rejected submission can be shown exactly as it was typed. */
		values: Record<string, string | undefined>;
		errors?: Record<string, Text[] | undefined>;
		/** Ask how many equal sets to add, instead of the position of one. */
		adding?: boolean;
	}

	let { values, errors = {}, adding = false }: Props = $props();
	const id = $props.id();

	interface Field {
		name: string;
		label: Text;
		min?: number;
		max?: number;
		step?: string;
		required?: boolean;
		mode?: 'numeric' | 'decimal';
		placeholder?: string;
	}

	const fields: Field[] = $derived([
		adding
			? { name: 'setCount', label: 'Sets', min: 1, max: 20, required: true, mode: 'numeric' }
			: { name: 'setNumber', label: 'Set', min: 1, required: true, mode: 'numeric' },
		{ name: 'reps', label: 'Reps', min: 0, required: true, mode: 'numeric', placeholder: '8' },
		{ name: 'weight', label: 'Weight', min: 0, step: '0.01', mode: 'decimal', placeholder: '60' },
		{ name: 'weightUnit', label: 'Unit' },
		{ name: 'restTimeSeconds', label: 'Rest (sec)', min: 0, mode: 'numeric', placeholder: '90' }
	]);
</script>

{#each fields as field (field.name)}
	{@const error = errors[field.name]?.[0]}
	{@const errorId = `${id}-${field.name}-error`}
	<div>
		<label class="field-label" for={`${id}-${field.name}`}>{t(field.label)}</label>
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
				max={field.max}
				step={field.step ?? 1}
				inputmode={field.mode}
				required={field.required}
				placeholder={field.placeholder}
				value={values[field.name] ?? ''}
				aria-invalid={error ? 'true' : undefined}
				aria-describedby={error ? errorId : undefined}
				class="field-control !min-h-11 !px-3 !py-2"
			/>
		{/if}
		{#if error}<p id={errorId} class="field-error">{t(error)}</p>{/if}
	</div>
{/each}
