<script lang="ts">
	import { enhance } from '$app/forms';
	import { currentWorkoutDate } from '$lib/workout-date';
	import { onMount } from 'svelte';

	interface Props {
		workoutId: number;
		/** Makes a repeated submission of the same form create one workout, not two. */
		repeatToken: string;
	}

	let { workoutId, repeatToken }: Props = $props();
	let date = $state('');
	let repeating = $state(false);

	// The Workout Date is the Athlete's own calendar day, which only the browser knows.
	onMount(() => {
		date = currentWorkoutDate();
	});
</script>

<form
	method="POST"
	action="?/repeatWorkout"
	use:enhance={() => {
		repeating = true;
		return async ({ update }) => {
			await update({ reset: false });
			repeating = false;
		};
	}}
>
	<input type="hidden" name="workoutId" value={workoutId} />
	<input type="hidden" name="repeatToken" value={repeatToken} />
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
</form>
