<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { activeDurationSeconds, formatDuration, remainingRestSeconds } from '$lib/live-workout';
	import {
		formatConvertedLoad,
		formatSetPerformance,
		type PersonalBestKind,
		type WeightUnit
	} from '$lib/set-comparison';
	import { formatWorkoutDate } from '$lib/workout-date';
	import { onMount } from 'svelte';

	const personalBestLabels: Record<PersonalBestKind, string> = {
		load: 'New best load',
		reps: 'New best reps',
		estimated_max: 'New best est. max'
	};

	let { data, form } = $props();
	let now = $state(Date.now());
	let restAnnouncement = $state('');
	let previousRest = $state(0);

	const elapsed = $derived(
		data.workout.sessionStatus === 'finished'
			? (data.workout.durationSeconds ?? 0)
			: activeDurationSeconds(data.workout.durationSeconds, data.workout.activeStartedAt, now)
	);
	const restRemaining = $derived(remainingRestSeconds(data.workout.restEndsAt, now));
	const completedCount = $derived(
		data.workout.workoutExercises.reduce(
			(total, entry) =>
				total + entry.sets.filter((entrySet) => entrySet.status === 'completed').length,
			0
		)
	);
	const totalSets = $derived(
		data.workout.workoutExercises.reduce((total, entry) => total + entry.sets.length, 0)
	);

	$effect(() => {
		if (previousRest > 0 && restRemaining === 0)
			restAnnouncement = 'Rest complete. Ready for your next set.';
		previousRest = restRemaining;
	});

	onMount(() => {
		const refresh = () => (now = Date.now());
		const interval = window.setInterval(refresh, 1000);
		document.addEventListener('visibilitychange', refresh);
		return () => {
			window.clearInterval(interval);
			document.removeEventListener('visibilitychange', refresh);
		};
	});

	function confirmFinish(event: SubmitEvent) {
		if (!window.confirm('Finish this workout? Editing will be locked until you reopen it.'))
			event.preventDefault();
	}
</script>

<svelte:head><title>Live training · {data.workout.name || 'Workout'}</title></svelte:head>

<div class="live-shell">
	<header class="live-header">
		<a
			href={resolve('/workouts/[workoutId]', { workoutId: String(data.workout.id) })}
			class="back-link">← Workout details</a
		>
		<div class="live-heading">
			<div>
				<p class="eyebrow">Live training</p>
				<h1>{data.workout.name || 'Untitled workout'}</h1>
			</div>
			<div class="session-clock" aria-label={`Workout duration ${formatDuration(elapsed)}`}>
				<span>Session</span><strong>{formatDuration(elapsed)}</strong>
			</div>
		</div>
		<div class="progress-track" aria-label={`${completedCount} of ${totalSets} sets completed`}>
			<span style={`width: ${totalSets ? (completedCount / totalSets) * 100 : 0}%`}></span>
		</div>
		<p class="progress-label">{completedCount} / {totalSets} sets complete</p>
	</header>

	<p class="sr-only" aria-live="assertive">{restAnnouncement}</p>
	{#if data.workout.restEndsAt}
		<aside class:rest-done={restRemaining === 0} class="rest-card" aria-live="polite">
			<div>
				<span>{restRemaining > 0 ? 'Rest timer' : 'Rest complete'}</span><strong
					>{formatDuration(restRemaining)}</strong
				>
			</div>
			<form method="POST" action="?/dismissRest" use:enhance>
				<button type="submit" class="button-ghost">Dismiss</button>
			</form>
		</aside>
	{/if}

	{#if form?.message}<p class="status-message">{form.message}</p>{/if}

	{#if data.workout.capabilities.canStart}
		<section class="start-card surface sport-stripe">
			<p class="eyebrow">Ready when you are</p>
			<h2>Start strong.</h2>
			<p>Your targets are set. Starting records the session time and unlocks set tracking.</p>
			<form method="POST" action="?/start" use:enhance>
				<input type="hidden" name="workoutId" value={data.workout.id} />
				<button type="submit" class="button-primary">Start Training Session</button>
			</form>
		</section>
	{:else if data.workout.capabilities.canReopen}
		<section class="start-card surface">
			<p class="eyebrow">Training Session finished</p>
			<h2>Session locked.</h2>
			<p>
				Finished in {formatDuration(data.workout.durationSeconds ?? 0)} with {completedCount} completed
				sets.
			</p>
			<p>
				{data.workout.trainingSegments.length}
				{data.workout.trainingSegments.length === 1 ? 'Training Segment' : 'Training Segments'}
			</p>
			{#if data.workout.capabilities.canReopen}
				<form method="POST" action="?/reopen" use:enhance>
					<input type="hidden" name="workoutId" value={data.workout.id} />
					<button type="submit" class="button-secondary">Reopen Training Session</button>
				</form>
			{/if}
		</section>
	{:else}
		<main class="exercise-stack">
			{#each data.workout.workoutExercises as workoutExercise, exerciseIndex (workoutExercise.id)}
				<section class="live-exercise surface">
					<header>
						<span>{String(exerciseIndex + 1).padStart(2, '0')}</span>
						<div>
							<p class="muscle-group">{workoutExercise.exercise.muscleGroup || 'Exercise'}</p>
							<h2>{workoutExercise.exercise.name}</h2>
							{#if data.performance}
								{@const lastPerformed = data.performance.lastPerformed[workoutExercise.exerciseId]}
								<p class="last-performed">
									{lastPerformed
										? `Last trained ${formatWorkoutDate(lastPerformed)}`
										: 'First time. Today sets your baseline.'}
								</p>
							{:else}
								<p class="last-performed">Past results are unavailable right now.</p>
							{/if}
						</div>
					</header>
					<div class="set-stack">
						{#each workoutExercise.sets as exerciseSet (exerciseSet.id)}
							{@const history = data.performance?.sets[exerciseSet.id]}
							{@const target = {
								reps: exerciseSet.reps,
								weight: exerciseSet.weight,
								weightUnit: exerciseSet.weightUnit as WeightUnit
							}}
							{@const result =
								exerciseSet.status === 'completed' && exerciseSet.actualReps !== null
									? {
											reps: exerciseSet.actualReps,
											weight: exerciseSet.actualWeight,
											weightUnit: exerciseSet.actualWeightUnit as WeightUnit
										}
									: null}
							{@const convertedLoad = history?.previous
								? formatConvertedLoad(history.previous, (result ?? target).weightUnit)
								: null}
							<article class={`live-set status-${exerciseSet.status}`}>
								<div class="set-summary">
									<span class="set-number"
										>{exerciseSet.setNumber}<span class="sr-only">, {exerciseSet.status}</span
										></span
									>
									<div class="last-time">
										<span>Last time</span>
										{#if history?.previous}
											<strong>{formatSetPerformance(history.previous)}</strong>
											{#if convertedLoad}<small>{convertedLoad}</small>{/if}
										{:else}
											<strong class="no-history">{data.performance ? 'No result' : '—'}</strong>
										{/if}
									</div>
									<div>
										{#if result}
											<span>Set Result</span>
											<strong>{formatSetPerformance(result)}</strong>
											{#if formatSetPerformance(result) !== formatSetPerformance(target)}
												<small>Target {formatSetPerformance(target)}</small>
											{/if}
										{:else}
											<span>Set Target</span>
											<strong>{formatSetPerformance(target)}</strong>
											<small>{exerciseSet.restTimeSeconds ?? 0}s rest</small>
										{/if}
									</div>
								</div>
								{#if exerciseSet.status === 'skipped' || history?.comparison || history?.personalBest}
									<div class="set-feedback">
										{#if exerciseSet.status === 'skipped'}<span>Skipped</span>{/if}
										{#if history?.comparison}
											<span class={`comparison-${history.comparison.direction}`}
												>{history.comparison.label}</span
											>
										{/if}
										{#if history?.personalBest}
											<span class="personal-best">{personalBestLabels[history.personalBest]}</span>
										{/if}
									</div>
								{/if}
								{#if exerciseSet.capabilities.canComplete}
									<form method="POST" action="?/recordSetResult" use:enhance class="actual-form">
										<input type="hidden" name="setId" value={exerciseSet.id} />
										<label
											>Reps<input
												name="reps"
												type="number"
												min="0"
												value={exerciseSet.reps}
												required
											/></label
										>
										<label
											>Load<input
												name="weight"
												type="number"
												min="0"
												step="0.01"
												value={exerciseSet.weight ?? ''}
											/></label
										>
										<label
											>Unit<select name="weightUnit"
												><option value="kg" selected={exerciseSet.weightUnit === 'kg'}>kg</option
												><option value="lb" selected={exerciseSet.weightUnit === 'lb'}>lb</option
												></select
											></label
										>
										<button type="submit" class="button-primary">Record Set Result</button>
									</form>
								{:else if exerciseSet.capabilities.canActivate || exerciseSet.capabilities.canSkip}
									<div class="set-actions">
										{#if exerciseSet.capabilities.canActivate}
											<form method="POST" action="?/activateSetTarget" use:enhance>
												<input type="hidden" name="setId" value={exerciseSet.id} /><button
													type="submit"
													class="button-primary"
													>{exerciseSet.status === 'skipped'
														? 'Restore & start'
														: 'Activate Set Target'}</button
												>
											</form>
										{/if}
										{#if exerciseSet.capabilities.canSkip}
											<form method="POST" action="?/skipSetTarget" use:enhance>
												<input type="hidden" name="setId" value={exerciseSet.id} /><button
													type="submit"
													class="button-ghost">Skip Set Target</button
												>
											</form>
										{/if}
									</div>
								{/if}
							</article>
						{/each}
					</div>
				</section>
			{/each}
		</main>
		{#if data.workout.capabilities.canFinish}
			<form method="POST" action="?/finish" use:enhance onsubmit={confirmFinish} class="finish-bar">
				<input type="hidden" name="workoutId" value={data.workout.id} />
				<button type="submit">Finish Training Session</button>
			</form>
		{/if}
	{/if}
</div>

<style>
	.live-shell {
		max-width: 760px;
		margin: 0 auto;
		padding-bottom: 7rem;
	}
	.live-header {
		position: relative;
		margin-bottom: 1.25rem;
	}
	.live-heading {
		display: flex;
		align-items: end;
		justify-content: space-between;
		gap: 1rem;
		margin-top: 1.4rem;
	}
	.live-heading h1 {
		margin: 0.35rem 0 0;
		font-size: clamp(2rem, 8vw, 3.7rem);
		font-weight: 950;
		line-height: 0.95;
		letter-spacing: -0.045em;
		text-transform: uppercase;
	}
	.session-clock {
		text-align: right;
	}
	.session-clock span,
	.progress-label {
		color: #788c82;
		font-size: 0.65rem;
		font-weight: 850;
		letter-spacing: 0.12em;
		text-transform: uppercase;
	}
	.session-clock strong {
		display: block;
		color: #3ee8cf;
		font-size: 1.45rem;
		font-variant-numeric: tabular-nums;
	}
	.progress-track {
		height: 6px;
		margin-top: 1.25rem;
		overflow: hidden;
		border-radius: 99px;
		background: rgba(255, 255, 255, 0.07);
	}
	.progress-track span {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: linear-gradient(90deg, #c8ff3d, #3ee8cf);
		transition: width 0.3s;
	}
	.progress-label {
		margin: 0.5rem 0 0;
	}
	.rest-card {
		position: sticky;
		top: 0.75rem;
		z-index: 20;
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 1rem;
		border: 1px solid rgba(62, 232, 207, 0.3);
		border-radius: 1rem;
		background: rgba(9, 31, 25, 0.95);
		padding: 0.8rem 1rem;
		box-shadow: 0 16px 50px rgba(0, 0, 0, 0.4);
		backdrop-filter: blur(16px);
	}
	.rest-card div {
		display: flex;
		align-items: baseline;
		gap: 0.8rem;
	}
	.rest-card span {
		color: #3ee8cf;
		font-size: 0.7rem;
		font-weight: 900;
		letter-spacing: 0.12em;
		text-transform: uppercase;
	}
	.rest-card strong {
		font-size: 1.5rem;
		font-variant-numeric: tabular-nums;
	}
	.rest-card.rest-done {
		border-color: #c8ff3d;
		background: rgba(41, 58, 18, 0.96);
		animation: pulse 1.2s ease-in-out 2;
	}
	.start-card {
		padding: 2rem;
	}
	.start-card h2 {
		margin: 0.6rem 0;
		font-size: 2.5rem;
		font-weight: 950;
		text-transform: uppercase;
	}
	.start-card p:not(.eyebrow) {
		max-width: 32rem;
		color: #91a39a;
	}
	.start-card form {
		margin-top: 1.5rem;
	}
	.exercise-stack {
		display: grid;
		gap: 1rem;
	}
	.live-exercise {
		overflow: hidden;
	}
	.live-exercise > header {
		display: flex;
		align-items: center;
		gap: 0.9rem;
		border-bottom: 1px solid rgba(255, 255, 255, 0.06);
		padding: 1rem;
	}
	.live-exercise > header > span {
		display: grid;
		width: 2.7rem;
		height: 2.7rem;
		place-items: center;
		border-radius: 0.75rem;
		background: rgba(200, 255, 61, 0.09);
		color: #c8ff3d;
		font-weight: 950;
	}
	.live-exercise header p {
		margin: 0;
	}
	.live-exercise header .last-performed {
		margin-top: 0.2rem;
		color: #9fb0a7;
		font-size: 0.8rem;
	}
	.live-exercise header .muscle-group {
		color: #3ee8cf;
		font-size: 0.62rem;
		font-weight: 850;
		letter-spacing: 0.12em;
		text-transform: uppercase;
	}
	.live-exercise h2 {
		margin: 0.15rem 0 0;
		font-size: 1.2rem;
	}
	.set-stack {
		display: grid;
		gap: 0.65rem;
		padding: 0.75rem;
	}
	.live-set {
		border: 1px solid rgba(255, 255, 255, 0.07);
		border-radius: 1rem;
		background: rgba(255, 255, 255, 0.025);
		padding: 0.8rem;
	}
	.set-summary {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) minmax(0, 1fr);
		align-items: start;
		gap: 0.75rem;
	}
	.set-number {
		display: grid;
		width: 2.2rem;
		height: 2.2rem;
		place-items: center;
		border-radius: 50%;
		background: #18251f;
		font-weight: 950;
	}
	.set-summary div > * {
		display: block;
	}
	.set-summary div > span,
	.set-summary small {
		color: #9fb0a7;
		font-size: 0.75rem;
	}
	.set-summary div > span {
		font-weight: 700;
	}
	.set-summary strong {
		font-size: 1.05rem;
		font-variant-numeric: tabular-nums;
	}
	.set-summary .last-time > span {
		color: #3ee8cf;
	}
	.set-summary .no-history {
		color: #9fb0a7;
	}
	.set-feedback {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin: 0.6rem 0 0 2.95rem;
	}
	.set-feedback span {
		border-radius: 0.5rem;
		background: rgba(255, 255, 255, 0.08);
		padding: 0.3rem 0.55rem;
		color: #d3ddd8;
		font-size: 0.8rem;
		font-weight: 800;
	}
	.set-feedback .comparison-up {
		background: rgba(200, 255, 61, 0.12);
		color: #c8ff3d;
	}
	.set-feedback .comparison-down {
		background: rgba(255, 122, 69, 0.12);
		color: #ff9a70;
	}
	.set-feedback .personal-best {
		background: #c8ff3d;
		color: #07100c;
	}
	.status-active {
		border-color: rgba(200, 255, 61, 0.45);
		background: rgba(200, 255, 61, 0.045);
	}
	.status-active .set-number {
		background: #c8ff3d;
		color: #07100c;
	}
	.status-completed {
		border-color: rgba(62, 232, 207, 0.17);
	}
	.status-skipped .set-summary {
		opacity: 0.65;
	}
	.actual-form {
		display: grid;
		grid-template-columns: 1fr 1fr 0.7fr;
		gap: 0.55rem;
		margin-top: 0.9rem;
	}
	.actual-form label {
		color: #9aaca3;
		font-size: 0.62rem;
		font-weight: 850;
		letter-spacing: 0.07em;
		text-transform: uppercase;
	}
	.actual-form input,
	.actual-form select {
		width: 100%;
		min-height: 2.8rem;
		margin-top: 0.35rem;
		border: 1px solid rgba(255, 255, 255, 0.1);
		border-radius: 0.7rem;
		background: #07100c;
		color: white;
		padding: 0.65rem;
	}
	.actual-form button {
		grid-column: 1/-1;
		min-height: 3.4rem;
	}
	.set-actions {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 0.5rem;
		margin-top: 0.8rem;
	}
	.set-actions form:first-child button {
		width: 100%;
	}
	.finish-bar {
		position: fixed;
		right: 0;
		bottom: 0;
		left: 0;
		z-index: 30;
		padding: 0.8rem max(1rem, calc((100vw - 760px) / 2));
		background: linear-gradient(0deg, #07100c 70%, transparent);
	}
	.finish-bar button {
		width: 100%;
		min-height: 3.4rem;
		border: 1px solid rgba(255, 122, 69, 0.35);
		border-radius: 0.9rem;
		background: #27150f;
		color: #ff9a70;
		font-weight: 900;
	}
	.sr-only {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
	}
	@keyframes pulse {
		50% {
			box-shadow: 0 0 0 8px rgba(200, 255, 61, 0.12);
		}
	}
	@media (max-width: 540px) {
		.live-heading {
			align-items: start;
		}
		.actual-form {
			grid-template-columns: 1fr 1fr;
		}
		.actual-form label:last-of-type {
			grid-column: 1/-1;
		}
		.set-actions button {
			min-height: 3.25rem;
		}
		.start-card {
			padding: 1.4rem;
		}
	}
	@media (max-width: 360px) {
		.set-summary {
			gap: 0.5rem;
		}
		.set-summary strong {
			font-size: 0.9rem;
		}
	}
</style>
