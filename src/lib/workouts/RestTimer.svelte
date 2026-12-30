<script lang="ts">
	import ActionForm from './ActionForm.svelte';
	import type { SessionClock } from './session-clock.svelte';

	interface Props {
		clock: SessionClock;
		/** What to do when rest is over. */
		upNext: { setTargetId: number; description: string; canActivate: boolean } | null;
	}

	let { clock, upNext }: Props = $props();
</script>

<!-- The region outlives the card, and the ticking digits stay out of it: only news is read out. -->
<p class="sr-only" role="status">{clock.announcement}</p>

{#if clock.rest !== 'none'}
	<aside class:over={clock.rest === 'over'} aria-label="Rest">
		<div>
			<p class="countdown">
				<span>{clock.rest === 'resting' ? 'Rest timer' : 'Rest complete'}</span>
				<strong role="timer">{clock.restRemaining}</strong>
			</p>
			{#if upNext}<p class="next">Next: {upNext.description}</p>{/if}
		</div>
		{#if clock.rest === 'over' && upNext?.canActivate}
			<ActionForm action="?/activateSetTarget" fields={{ setId: upNext.setTargetId }}>
				<button type="submit" class="button-primary">Start next set</button>
			</ActionForm>
		{:else}
			<ActionForm action="?/dismissRest">
				<button type="submit" class="button-ghost"
					>{clock.rest === 'resting' ? 'Skip rest' : 'Dismiss'}</button
				>
			</ActionForm>
		{/if}
	</aside>
{/if}

<style>
	aside {
		position: sticky;
		/* Clears the site header, which is sticky too. */
		top: 5.25rem;
		z-index: 20;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 1rem;
		margin-bottom: 1rem;
		border: 1px solid rgba(62, 232, 207, 0.3);
		border-radius: 1rem;
		background: rgba(9, 31, 25, 0.95);
		padding: 0.8rem 1rem;
		box-shadow: 0 16px 50px rgba(0, 0, 0, 0.4);
		backdrop-filter: blur(16px);
	}
	aside.over {
		border-color: var(--lime);
		background: rgba(41, 58, 18, 0.96);
	}
	p {
		margin: 0;
	}
	.countdown {
		display: flex;
		align-items: baseline;
		gap: 0.8rem;
	}
	span {
		color: var(--aqua);
		font-size: 0.7rem;
		font-weight: 900;
		letter-spacing: 0.12em;
		text-transform: uppercase;
	}
	strong {
		font-size: 1.5rem;
		font-variant-numeric: tabular-nums;
	}
	.next {
		color: #c3d0c9;
		font-size: 0.85rem;
	}
	button {
		flex: none;
		white-space: nowrap;
	}
	@media (prefers-reduced-motion: no-preference) {
		aside.over {
			animation: pulse 1.2s ease-in-out 2;
		}
	}
	@keyframes pulse {
		50% {
			box-shadow: 0 0 0 8px rgba(200, 255, 61, 0.12);
		}
	}
</style>
