<script lang="ts">
	import { resolve } from '$app/paths';
	import type { Snippet } from 'svelte';
	import ActionForm from './ActionForm.svelte';
	import { today } from './today.svelte';

	interface Props {
		/** Makes a repeated submission create one workout, not two. */
		token: string;
		class?: string;
		/** Shows an error below the site header instead of inside it. */
		inHeader?: boolean;
		children: Snippet;
	}

	let {
		token,
		class: className = 'button-primary',
		inHeader = false,
		children: label
	}: Props = $props();
	const workoutDay = today();
</script>

<!--
@component
Starts a workout for today and opens it, ready for its first exercise. The Athlete can name it or
move it to another day there.
-->
<div class={{ 'in-header': inHeader }}>
	<ActionForm
		action={resolve('/') + '?/create'}
		fields={{ creationToken: token, date: workoutDay.date }}
	>
		{#snippet children({ pending })}
			<button type="submit" disabled={pending || !workoutDay.date} class={className}>
				{@render label()}
			</button>
		{/snippet}
	</ActionForm>
</div>

<style>
	.in-header :global(.field-error) {
		position: fixed;
		top: 5rem;
		right: 1rem;
		left: 1rem;
		max-width: 26rem;
		margin: 0 0 0 auto;
		border: 1px solid rgba(255, 122, 69, 0.4);
		border-radius: 0.9rem;
		background: #27150f;
		padding: 0.75rem 1rem;
	}
</style>
