<script lang="ts">
	import type { RepeatableWorkout } from '$lib/training/application/read-models';
	import { currentWorkoutDate, formatWorkoutDate } from '$lib/workout-date';
	import { onMount } from 'svelte';
	import ActionForm from './ActionForm.svelte';

	interface Props {
		/** Newest first. The token makes a repeated submission create one workout, not two. */
		workouts: (RepeatableWorkout & { repeatToken: string })[];
	}

	let { workouts }: Props = $props();
	let date = $state('');

	// The Workout Date is the Athlete's own calendar day, which only the browser knows.
	const readDate = () => {
		date = currentWorkoutDate();
	};
	onMount(readDate);
</script>

<!-- A phone can keep this page open overnight. -->
<svelte:document onvisibilitychange={readDate} />

<section>
	<h1 class="m-0 text-3xl font-black tracking-tight text-white sm:text-4xl">Train again</h1>
	<p class="mt-2 text-sm text-[#9bada4]">One tap copies the workout to today and starts it.</p>
	<ul class="mt-5 grid list-none gap-3 p-0">
		{#each workouts as workout, index (workout.id)}
			{@const name = workout.name?.trim() || 'Untitled workout'}
			<li class={['surface p-5', index === 0 && '!border-[#c8ff3d]/45 !bg-[#c8ff3d]/8']}>
				<ActionForm
					action="?/trainAgain"
					fields={{ workoutId: workout.id, repeatToken: workout.repeatToken, date }}
				>
					{#snippet children({ pending })}
						<div class="flex flex-wrap items-center justify-between gap-4">
							<div class="min-w-0 flex-[1_1_14rem]">
								<h2 class="m-0 text-lg font-black break-words text-white">{name}</h2>
								<p class="mt-1 line-clamp-2 text-sm text-[#b1c0b8]">
									{workout.exercises.join(', ')}
								</p>
								<p class="mt-1 text-xs font-bold text-[#82958c]">
									Last trained {formatWorkoutDate(workout.date)}
								</p>
							</div>
							<button
								type="submit"
								disabled={pending || !date}
								aria-label="Train again: {name}"
								class={[
									index === 0 ? 'button-primary' : 'button-secondary',
									'w-full flex-none sm:w-auto sm:min-w-44'
								]}
							>
								{pending ? 'Starting…' : 'Train again'}
							</button>
						</div>
					{/snippet}
				</ActionForm>
			</li>
		{/each}
	</ul>
</section>
