<script lang="ts">
	import { currentWorkoutDate } from '$lib/workout-date';
	import { onMount } from 'svelte';
	import ActionForm from './ActionForm.svelte';

	interface Props {
		workoutId: number;
		/** Makes a repeated submission of the same form create one workout, not two. */
		repeatToken: string;
	}

	let { workoutId, repeatToken }: Props = $props();
	let date = $state('');

	// The Workout Date is the Athlete's own calendar day, which only the browser knows.
	onMount(() => {
		date = currentWorkoutDate();
	});
</script>

<ActionForm action="?/repeatWorkout" fields={{ workoutId, repeatToken }}>
	{#snippet children({ pending: repeating })}
		<label class="field-label" for="repeat-date">Repeat on</label>
		<input
			id="repeat-date"
			type="date"
			name="date"
			bind:value={date}
			required
			class="field-control mb-2 !min-h-11 !py-2"
		/>
		<button type="submit" disabled={repeating || !date} class="button-primary min-w-44">
			{repeating ? 'Building workout…' : 'Repeat workout'}
		</button>
	{/snippet}
</ActionForm>
