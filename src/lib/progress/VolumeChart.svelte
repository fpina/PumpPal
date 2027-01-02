<script lang="ts">
	import { useI18n } from '$lib/i18n';
	import { fromKg, type WeightUnit } from '$lib/training/domain/set-performance';
	import type { VolumeBar } from '$lib/training/domain/training-progress';
	import { axisTicks } from './axis';
	import ChartFrame from './ChartFrame.svelte';

	const { t, date, number } = useI18n();

	interface Props {
		bars: VolumeBar[];
		unit: WeightUnit;
	}

	let { bars, unit }: Props = $props();

	const volumes = $derived(bars.map(({ kgPerWeek }) => fromKg(kgPerWeek, unit)));
	const ticks = $derived(axisTicks(volumes, { includeZero: true }));
	const points = $derived(
		bars.map((bar, index) => ({
			x: (index + 0.5) / bars.length,
			title: t(bar.inProgress ? '{from} to {to}, in progress' : '{from} to {to}', {
				from: date(bar.from),
				to: date(bar.to)
			}),
			lines: [`${number(volumes[index])} ${unit}`]
		}))
	);
	const axisLabels = $derived(
		bars.length > 1 ? [date(bars[0].from), date(bars.at(-1)!.from)] : [date(bars[0].from)]
	);
</script>

<ChartFrame label={t('Weekly volume')} {points} {ticks} formatTick={number} {axisLabels}>
	{#snippet marks(active)}
		<div class="bars">
			{#each volumes as volume, index (bars[index].from)}
				<div class="slot">
					<div
						class="bar"
						class:in-progress={bars[index].inProgress}
						class:faded={active !== null && active !== index}
						style:height={`${(volume / ticks.at(-1)!) * 100}%`}
					></div>
				</div>
			{/each}
		</div>
	{/snippet}
</ChartFrame>

<style>
	.bars {
		position: absolute;
		inset: 0;
		display: flex;
		gap: 2px;
	}
	.slot {
		display: flex;
		flex: 1;
		align-items: flex-end;
		justify-content: center;
		min-width: 0;
	}
	.bar {
		width: 100%;
		max-width: 24px;
		border-radius: 4px 4px 0 0;
		background: var(--lime);
		transition: opacity 120ms;
	}
	/* Hatched, because this week can still grow. */
	.bar.in-progress {
		background: repeating-linear-gradient(
			135deg,
			var(--lime) 0 3px,
			rgba(200, 255, 61, 0.35) 3px 6px
		);
	}
	.bar.faded {
		opacity: 0.45;
	}
</style>
