<script lang="ts">
	import { daysBetween } from '$lib/training/domain/calendar';
	import {
		formatSetPerformance,
		fromKg,
		type WeightUnit
	} from '$lib/training/domain/set-performance';
	import type { SessionPerformance } from '$lib/training/domain/training-progress';
	import { axisTicks } from './axis';
	import ChartFrame from './ChartFrame.svelte';
	import { formatDay, formatNumber } from './format';

	interface Props {
		/** By Workout Date, each with an estimated max. */
		sessions: SessionPerformance[];
		unit: WeightUnit;
	}

	let { sessions, unit }: Props = $props();

	const values = $derived(sessions.map(({ estimatedMaxKg }) => fromKg(estimatedMaxKg, unit)));
	const ticks = $derived(axisTicks(values, { includeZero: false }));
	const days = $derived(daysBetween(sessions[0].date, sessions.at(-1)!.date));

	const height = (value: number) => (value - ticks[0]) / (ticks.at(-1)! - ticks[0]);
	const points = $derived(
		sessions.map((session, index) => ({
			x: days === 0 ? 0.5 : daysBetween(sessions[0].date, session.date) / days,
			y: height(values[index]),
			title: formatDay(session.date),
			lines: [`${formatNumber(values[index], 1)} ${unit}`, formatSetPerformance(session.topSet)]
		}))
	);
	const path = $derived(
		points.map(({ x, y }, index) => `${index ? 'L' : 'M'}${x * 100} ${(1 - y) * 100}`).join('')
	);
	const axisLabels = $derived(
		days === 0
			? ['', formatDay(sessions[0].date), '']
			: [formatDay(sessions[0].date), formatDay(sessions.at(-1)!.date)]
	);
</script>

<ChartFrame
	label="Estimated max over time"
	{points}
	{ticks}
	formatTick={(value) => formatNumber(value, 1)}
	{axisLabels}
>
	{#snippet marks(active)}
		{@const point = points[active ?? points.length - 1]}
		<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
			<path d={path} />
		</svg>
		{#if active !== null}<div class="crosshair" style:left={`${point.x * 100}%`}></div>{/if}
		<div class="dot" style:left={`${point.x * 100}%`} style:bottom={`${point.y * 100}%`}></div>
	{/snippet}
</ChartFrame>

<style>
	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
	}
	path {
		fill: none;
		stroke: var(--aqua);
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-width: 2px;
		vector-effect: non-scaling-stroke;
	}
	.crosshair {
		position: absolute;
		top: 0;
		bottom: 0;
		width: 1px;
		background: rgba(255, 255, 255, 0.25);
	}
	.dot {
		position: absolute;
		width: 14px;
		height: 14px;
		border: 2px solid #0f1d17;
		border-radius: 50%;
		background: var(--aqua);
		transform: translate(-50%, 50%);
	}
</style>
