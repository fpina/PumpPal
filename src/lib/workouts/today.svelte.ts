import { currentWorkoutDate } from '$lib/workout-date';
import { onMount } from 'svelte';

/**
 * The Workout Date of today. It is the Athlete's own calendar day, which only the browser knows, so
 * it is empty until the page is interactive. Call it while a component is being created.
 */
export function today() {
	let date = $state('');
	onMount(() => {
		const read = () => {
			date = currentWorkoutDate();
		};
		read();
		// A phone can keep a page open overnight.
		document.addEventListener('visibilitychange', read);
		return () => document.removeEventListener('visibilitychange', read);
	});
	return {
		get date() {
			return date;
		}
	};
}
