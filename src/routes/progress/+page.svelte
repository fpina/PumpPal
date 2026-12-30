<script lang="ts">
	import { goto } from '$app/navigation';
	import { navigating } from '$app/state';
	import { resolve } from '$app/paths';
	import EstimatedMaxChart from '$lib/progress/EstimatedMaxChart.svelte';
	import { formatDay, formatNumber } from '$lib/progress/format';
	import VolumeChart from '$lib/progress/VolumeChart.svelte';
	import {
		formatConvertedLoad,
		formatSetPerformance,
		fromKg,
		type SetPerformance
	} from '$lib/training/domain/set-performance';

	const ranges = [
		{ value: '4-weeks', label: '4 weeks' },
		{ value: '12-weeks', label: '12 weeks' },
		{ value: 'all-time', label: 'All time' }
	];

	let { data } = $props();

	const summary = $derived(data.summary);
	const unit = $derived(data.unit);
	const selected = $derived(data.selected);
	const hasSets = $derived(summary.bars.some(({ kgPerWeek }) => kgPerWeek > 0));

	const load = (kilograms: number, decimals?: number) =>
		`${formatNumber(fromKg(kilograms, unit), decimals)} ${unit}`;

	/** The address of this page with one filter changed. */
	function address(change: Record<string, string | number>) {
		const filters = { range: data.range, unit, exercise: selected?.exercise.id, ...change };
		const query = Object.entries(filters)
			.filter(([, value]) => value !== undefined)
			.map(([name, value]) => `${name}=${value}`);
		return `?${query.join('&')}` as const;
	}
</script>

<svelte:head><title>Your progress · PumpPal</title></svelte:head>

{#snippet performance(set: SetPerformance)}
	{@const converted = formatConvertedLoad(set, unit)}
	{formatSetPerformance(set)}{#if converted}<small>{converted}</small>{/if}
{/snippet}

<div class="space-y-6">
	<header>
		<p class="eyebrow">Your progress</p>
		<h1 class="page-title mt-4">See the work add up</h1>
	</header>

	{#if data.lastTrained === null}
		<section class="surface px-6 py-14 text-center">
			<h2 class="text-2xl font-black">Nothing to measure yet</h2>
			<p class="mx-auto mt-2 max-w-md text-sm leading-6 text-[#9fb0a7]">
				Record sets in a Training Session and your volume, strength, and Personal Bests show up
				here.
			</p>
			<a href={resolve('/')} class="button-primary mt-6">Go to your workouts</a>
		</section>
	{:else}
		<div class="filters">
			<nav aria-label="Time range">
				{#each ranges as { value, label } (value)}
					<a
						href={resolve('/progress') + address({ range: value })}
						data-sveltekit-noscroll
						data-sveltekit-keepfocus
						aria-current={data.range === value ? 'true' : undefined}>{label}</a
					>
				{/each}
			</nav>
			<nav aria-label="Unit">
				{#each ['kg', 'lb'] as value (value)}
					<a
						href={resolve('/progress') + address({ unit: value })}
						data-sveltekit-noscroll
						data-sveltekit-keepfocus
						aria-current={unit === value ? 'true' : undefined}>{value}</a
					>
				{/each}
			</nav>
		</div>

		<div class="results space-y-6" class:loading={navigating.to?.route.id === '/progress'}>
			<dl class="cards">
				<div class="surface">
					<dt>Completed workouts</dt>
					<dd>{formatNumber(summary.completedWorkouts, 0)}</dd>
				</div>
				<div class="surface">
					<dt>Workouts per week</dt>
					<dd>{formatNumber(summary.workoutsPerWeek, 1)}</dd>
				</div>
				<div class="surface">
					<dt>Total volume</dt>
					<dd>{formatNumber(fromKg(summary.volumeKg, unit), 0)} <span>{unit}</span></dd>
				</div>
				<div class="surface">
					<dt>Personal Bests</dt>
					<dd>{formatNumber(summary.personalBests, 0)}</dd>
				</div>
			</dl>

			<section class="surface panel" aria-labelledby="volume-heading">
				<h2 id="volume-heading">Weekly volume</h2>
				<p class="explanation">
					Volume is reps × load, added up over completed sets, in {unit}.
					{#if summary.weeksPerBar > 1}
						Each bar is the average week of {summary.weeksPerBar} weeks.
					{/if}
					{#if summary.bars.some(({ inProgress, kgPerWeek }) => inProgress && kgPerWeek > 0)}
						The striped bar is still in progress.
					{/if}
					{#if summary.setsWithoutLoad > 0}
						{formatNumber(summary.setsWithoutLoad, 0)} bodyweight {summary.setsWithoutLoad === 1
							? 'set is'
							: 'sets are'} not counted, because PumpPal does not know your bodyweight.
					{/if}
				</p>
				{#if hasSets}
					<VolumeChart bars={summary.bars} {unit} />
					<details>
						<summary>Show as a table</summary>
						<table>
							<thead><tr><th>Weeks</th><th>Volume per week</th></tr></thead>
							<tbody>
								{#each summary.bars.toReversed() as bar (bar.from)}
									<tr>
										<td>{formatDay(bar.from)} to {formatDay(bar.to)}</td>
										<td>{load(bar.kgPerWeek, 0)}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</details>
				{:else}
					<p class="empty">
						No loaded sets in this range. You last trained on {formatDay(data.lastTrained)}.
						{#if data.range !== 'all-time'}
							<a
								href={resolve('/progress') + address({ range: 'all-time' })}
								data-sveltekit-noscroll>Show all time</a
							>
						{/if}
					</p>
				{/if}
			</section>

			{#if selected}
				{@const { bestLoad, bestEstimatedMax, mostReps, recentSessions, trend } = selected}
				<section class="surface panel" aria-labelledby="exercise-heading">
					<div class="exercise-heading">
						<h2 id="exercise-heading">{selected.exercise.name}</h2>
						<label>
							<span class="sr-only">Exercise</span>
							<select
								class="field-control"
								value={selected.exercise.id}
								onchange={(event) =>
									goto(resolve('/progress') + address({ exercise: event.currentTarget.value }), {
										noScroll: true,
										keepFocus: true
									})}
							>
								{#each data.exercises as exercise (exercise.id)}
									<option value={exercise.id}>{exercise.name}</option>
								{/each}
							</select>
						</label>
					</div>

					{#if recentSessions.length === 0}
						<p class="empty">
							Not trained in this range. The last time was {formatDay(selected.lastPerformed)}.
						</p>
					{:else}
						<dl class="bests">
							{#if bestLoad}
								<div>
									<dt>Best load</dt>
									<dd>{@render performance(bestLoad)}</dd>
								</div>
							{/if}
							{#if bestEstimatedMax}
								<div>
									<dt>Best estimated max</dt>
									<dd>
										{load(bestEstimatedMax.kg, 1)}
										<small>from {formatSetPerformance(bestEstimatedMax.set)}</small>
										{#if selected.allTimeEstimatedMax && selected.allTimeEstimatedMax.kg > bestEstimatedMax.kg}
											<small>All time: {load(selected.allTimeEstimatedMax.kg, 1)}</small>
										{/if}
									</dd>
								</div>
							{:else if mostReps}
								<div>
									<dt>Most reps</dt>
									<dd>{@render performance(mostReps)}</dd>
								</div>
							{/if}
						</dl>

						{#if trend.points.length > 0}
							<h3>Estimated max over time</h3>
							<p class="explanation">
								The one-rep max your best set points to: load × (1 + reps ÷ 30). It is less exact
								above about 10 reps.
								{#if trend.points.length === 1}One more session starts a trend.{/if}
								{#if trend.weeksPerPoint === 1}
									Each point is the best session of a week.
								{:else if trend.weeksPerPoint}
									Each point is the best session in {trend.weeksPerPoint} weeks.
								{/if}
							</p>
							<EstimatedMaxChart sessions={trend.points} {unit} />
						{:else}
							<p class="explanation">An estimated max needs a set with a load.</p>
						{/if}

						<h3>Recent sessions</h3>
						<div class="overflow-x-auto">
							<table>
								<thead>
									<tr><th>Date</th><th>Best set</th><th>Sets</th><th>Volume</th></tr>
								</thead>
								<tbody>
									{#each recentSessions as session (session.sessionId)}
										<tr>
											<td>{formatDay(session.date)}</td>
											<td>{@render performance(session.topSet)}</td>
											<td>{session.setCount}</td>
											<td>{session.volumeKg > 0 ? load(session.volumeKg, 0) : '—'}</td>
										</tr>
									{/each}
								</tbody>
							</table>
						</div>
						{#if selected.sessionCount > recentSessions.length}
							<p class="explanation mt-3">
								The latest {recentSessions.length} of {formatNumber(selected.sessionCount, 0)} sessions.
							</p>
						{/if}
					{/if}
				</section>
			{/if}
		</div>
	{/if}
</div>

<style>
	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: 0.75rem;
	}
	.filters nav {
		display: flex;
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 0.9rem;
		padding: 0.25rem;
	}
	.filters a {
		display: grid;
		min-width: 2.75rem;
		min-height: 2.75rem;
		place-items: center;
		border-radius: 0.7rem;
		color: #becbc4;
		padding-inline: 0.9rem;
		font-size: 0.85rem;
		font-weight: 800;
		text-decoration: none;
	}
	.filters a:hover {
		color: var(--lime);
	}
	.filters a[aria-current] {
		background: var(--lime);
		color: #07100c;
	}
	.results {
		transition: opacity 150ms;
	}
	.results.loading {
		opacity: 0.55;
	}
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(9.5rem, 1fr));
		gap: 0.75rem;
	}
	.cards > div {
		padding: 1.1rem 1.2rem;
	}
	dt {
		color: #9fb0a7;
		font-size: 0.8rem;
		font-weight: 700;
	}
	dd {
		margin: 0.25rem 0 0;
		font-size: 1.25rem;
		font-weight: 900;
	}
	.cards dd {
		font-size: clamp(1.5rem, 6vw, 1.9rem);
		line-height: 1.1;
		white-space: nowrap;
	}
	.cards dd span {
		color: #9fb0a7;
		font-size: 1rem;
	}
	small {
		display: block;
		color: #9fb0a7;
		font-size: 0.8rem;
		font-weight: 600;
	}
	.panel {
		padding: clamp(1.2rem, 4vw, 1.9rem);
	}
	h2 {
		margin: 0;
		font-size: 1.35rem;
		font-weight: 900;
	}
	h3 {
		margin: 1.9rem 0 0.4rem;
		font-size: 1rem;
		font-weight: 850;
	}
	.explanation {
		max-width: 46rem;
		margin: 0.4rem 0 1.6rem;
		color: #9fb0a7;
		font-size: 0.85rem;
		line-height: 1.55;
	}
	.empty {
		margin: 1rem 0 0;
		color: #c3d0c9;
	}
	.empty a {
		color: var(--lime);
		font-weight: 800;
	}
	.exercise-heading {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
	}
	.exercise-heading label {
		width: min(100%, 18rem);
	}
	.bests {
		display: flex;
		flex-wrap: wrap;
		gap: 1.25rem 3rem;
		margin: 1.2rem 0 0;
	}
	details {
		margin-top: 1rem;
	}
	summary {
		width: fit-content;
		min-height: 2.75rem;
		align-content: center;
		color: var(--aqua);
		cursor: pointer;
		font-size: 0.85rem;
		font-weight: 750;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.9rem;
		font-variant-numeric: tabular-nums;
	}
	th {
		color: #9fb0a7;
		font-size: 0.75rem;
		font-weight: 750;
		text-align: left;
	}
	th,
	td {
		border-bottom: 1px solid rgba(255, 255, 255, 0.06);
		padding: 0.6rem 0.75rem 0.6rem 0;
	}
	th:last-child,
	td:last-child {
		padding-right: 0;
		text-align: right;
	}
</style>
