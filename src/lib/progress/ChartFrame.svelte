<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Point {
		/** Where the point sits along the plot, from 0 to 1. */
		x: number;
		title: string;
		lines: string[];
	}

	interface Props {
		/** What a screen reader calls the chart. */
		label: string;
		points: Point[];
		ticks: number[];
		formatTick: (value: number) => string;
		axisLabels: string[];
		/** Draws the marks. Receives the index of the point being read, if any. */
		marks: Snippet<[active: number | null]>;
	}

	let { label, points, ticks, formatTick, axisLabels, marks }: Props = $props();

	let chosen = $state<number | null>(null);
	let pressed = false;
	const last = $derived(points.length - 1);
	/** Another range can have fewer points than the one being read. */
	const active = $derived(chosen === null ? null : Math.min(chosen, last));
	const reading = $derived(active === null ? null : points[active]);

	function nearest(event: PointerEvent & { currentTarget: HTMLElement }) {
		const { left, width } = event.currentTarget.getBoundingClientRect();
		const position = (event.clientX - left) / width;
		let best = 0;
		points.forEach(({ x }, index) => {
			if (Math.abs(x - position) < Math.abs(points[best].x - position)) best = index;
		});
		chosen = best;
	}
</script>

<div class="chart">
	<div class="ticks" aria-hidden="true">
		{#each ticks as tick, index (tick)}
			<span style:bottom={`${(index / (ticks.length - 1)) * 100}%`}>{formatTick(tick)}</span>
		{/each}
	</div>
	<div class="plot">
		{#each ticks as tick, index (tick)}
			<div class="gridline" style:bottom={`${(index / (ticks.length - 1)) * 100}%`}></div>
		{/each}
		{@render marks(active)}
		{#if reading}
			<div
				class="tooltip"
				aria-hidden="true"
				style:left={`${reading.x * 100}%`}
				style:transform={`translateX(${-reading.x * 100}%)`}
			>
				<strong>{reading.lines[0]}</strong>
				{#each reading.lines.slice(1) as line (line)}<span>{line}</span>{/each}
				<span>{reading.title}</span>
			</div>
		{/if}
		<!-- An invisible slider makes the chart readable by mouse, touch, arrow keys, and screen reader. -->
		<input
			type="range"
			min="0"
			max={last}
			aria-label={label}
			value={active ?? last}
			aria-valuetext={`${points[active ?? last].title}: ${points[active ?? last].lines.join(', ')}`}
			onpointermove={nearest}
			onpointerdown={(event) => {
				pressed = true;
				nearest(event);
			}}
			onpointerup={() => (pressed = false)}
			onpointercancel={() => (pressed = false)}
			onpointerleave={() => (chosen = null)}
			oninput={(event) => {
				// While pressed, the pointer decides: the native thumb is not aligned with the marks.
				if (!pressed) chosen = event.currentTarget.valueAsNumber;
			}}
			onfocus={() => (chosen ??= last)}
			onblur={() => (chosen = null)}
		/>
	</div>
	<div class="axis" aria-hidden="true">
		{#each axisLabels as text, index (index)}<span>{text}</span>{/each}
	</div>
</div>

<style>
	.chart {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: 0.5rem 0.75rem;
		font-size: 0.75rem;
		font-variant-numeric: tabular-nums;
	}
	.ticks {
		position: relative;
		min-width: 2.6rem;
		color: #9fb0a7;
	}
	.ticks span {
		position: absolute;
		right: 0;
		transform: translateY(50%);
		white-space: nowrap;
	}
	.plot {
		position: relative;
		height: 13rem;
	}
	.gridline {
		position: absolute;
		right: 0;
		left: 0;
		height: 1px;
		background: rgba(255, 255, 255, 0.07);
	}
	.tooltip {
		position: absolute;
		top: -0.5rem;
		z-index: 2;
		display: grid;
		border: 1px solid rgba(255, 255, 255, 0.14);
		border-radius: 0.7rem;
		background: #16241d;
		padding: 0.5rem 0.75rem;
		box-shadow: 0 10px 30px rgba(0, 0, 0, 0.45);
		color: #b1c0b8;
		pointer-events: none;
		white-space: nowrap;
	}
	.tooltip strong {
		color: var(--ink);
		font-size: 1rem;
	}
	input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		margin: 0;
		cursor: crosshair;
		opacity: 0;
		touch-action: pan-y;
	}
	.plot:has(input:focus-visible) {
		border-radius: 0.4rem;
		outline: 2px solid var(--lime);
		outline-offset: 6px;
	}
	.axis {
		display: flex;
		grid-column: 2;
		justify-content: space-between;
		color: #9fb0a7;
	}
</style>
