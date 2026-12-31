<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatSetPerformance } from '$lib/training/domain/set-performance';
	import { formatWorkoutDate } from '$lib/workout-date';
	import ActionForm from '$lib/workouts/ActionForm.svelte';
	import ConfirmForm from '$lib/workouts/ConfirmForm.svelte';
	import { keepScreenAwake } from '$lib/workouts/keep-awake.svelte';
	import LiveSet from '$lib/workouts/LiveSet.svelte';
	import RestTimer from '$lib/workouts/RestTimer.svelte';
	import { SessionClock } from '$lib/workouts/session-clock.svelte';
	import { untrack } from 'svelte';

	let { data, form } = $props();

	const workout = $derived(data.workout);
	const clock = new SessionClock(() => data.workout);
	keepScreenAwake(() => clock.rest === 'resting');

	const sets = $derived(
		workout.exercises.flatMap(({ exercise, sets }) =>
			sets.map((target) => ({ target, exerciseName: exercise.name }))
		)
	);
	const completedCount = $derived(sets.filter(({ target }) => target.state === 'completed').length);
	const openCount = $derived(
		sets.filter(({ target }) => target.state === 'planned' || target.state === 'active').length
	);
	const upNext = $derived.by(() => {
		const next =
			sets.find(({ target }) => target.state === 'active') ??
			sets.find(({ target }) => target.state === 'planned');
		if (!next) return null;
		const { target, exerciseName } = next;
		return {
			setTargetId: target.id,
			description: `${exerciseName}, set ${target.setNumber}, ${formatSetPerformance(target)}`
		};
	});
	const DOUBLE_TAP_MS = 1_000;
	/**
	 * When the set to do changes, one set closes and another opens. For a moment, the second half of a
	 * double tap would land on whatever moved under the finger.
	 */
	let settling = $state(false);
	// On its own, so that a refresh that leaves the set to do unchanged does not cut this short.
	const nextId = $derived(upNext?.setTargetId);
	let settledOn = untrack(() => nextId);
	$effect(() => {
		if (nextId === settledOn) return;
		settledOn = nextId;
		settling = true;
		const timeout = setTimeout(() => (settling = false), DOUBLE_TAP_MS);
		return () => clearTimeout(timeout);
	});
	/** The set that the last submission was about, when it is still here to say so. */
	const rejectedSetId = $derived.by(() => {
		const setId = form && 'setId' in form ? form.setId : null;
		const isShown =
			workout.lifecycle === 'active' && sets.some(({ target }) => target.id === setId);
		return isShown ? setId : null;
	});
	const finishConsequence = $derived(
		(openCount > 0
			? `${openCount} ${openCount === 1 ? 'set has' : 'sets have'} no result yet. `
			: '') + 'Editing is locked until you reopen the session.'
	);
</script>

<svelte:head><title>Live training · {workout.name || 'Workout'}</title></svelte:head>

<div class="live-shell">
	<header class="live-header">
		<a href={resolve('/workouts/[workoutId]', { workoutId: String(workout.id) })} class="back-link"
			>← Workout details</a
		>
		<div class="live-heading">
			<div>
				<p class="eyebrow">Live training</p>
				<h1>{workout.name || 'Untitled workout'}</h1>
			</div>
			<div class="session-clock" role="timer" aria-label={`Workout duration ${clock.elapsed}`}>
				<span>Session</span><strong>{clock.elapsed}</strong>
			</div>
		</div>
		<div class="progress-track" aria-hidden="true">
			<span style={`width: ${sets.length ? (completedCount / sets.length) * 100 : 0}%`}></span>
		</div>
		<p class="progress-label">{completedCount} / {sets.length} sets complete</p>
	</header>

	<RestTimer {clock} next={upNext?.description} />

	{#if form?.message && !rejectedSetId}
		<p class="status-message" role="alert">{form.message}</p>
	{/if}

	{#if workout.capabilities.canStart}
		<section class="start-card surface sport-stripe">
			<p class="eyebrow">Ready when you are</p>
			<h2>Start strong.</h2>
			<p>Your targets are set. Starting records the session time and unlocks set tracking.</p>
			<ActionForm action="?/start" fields={{ workoutId: workout.id }}>
				<button type="submit" class="button-primary">Start Training Session</button>
			</ActionForm>
		</section>
	{:else if workout.capabilities.canReopen}
		<section class="start-card surface">
			<p class="eyebrow">Training Session finished</p>
			<h2>Session locked.</h2>
			<p>
				Finished in {clock.elapsed} with {completedCount} completed {completedCount === 1
					? 'set'
					: 'sets'}.
			</p>
			<p>
				{workout.segmentCount}
				{workout.segmentCount === 1 ? 'Training Segment' : 'Training Segments'}
			</p>
			<ActionForm action="?/reopen" fields={{ workoutId: workout.id }}>
				<button type="submit" class="button-secondary">Reopen Training Session</button>
			</ActionForm>
		</section>
	{:else}
		<div class="exercise-stack">
			{#each workout.exercises as entry (entry.id)}
				<section class="live-exercise surface">
					<header>
						<span>{String(entry.position).padStart(2, '0')}</span>
						<div>
							<p class="muscle-group">{entry.exercise.muscleGroup || 'Exercise'}</p>
							<h2>{entry.exercise.name}</h2>
							{#if data.performance}
								{@const lastPerformed = data.performance.lastPerformed[entry.exercise.id]}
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
						{#each entry.sets as target (target.id)}
							{@const suggestion = data.suggestions[entry.exercise.id]}
							<LiveSet
								{target}
								history={data.performance?.sets[target.id]}
								isNext={target.id === nextId}
								{settling}
								advice={suggestion && { entry, suggestion }}
								problem={target.id === rejectedSetId ? form?.message : undefined}
							/>
						{/each}
					</div>
				</section>
			{/each}
		</div>
		{#if workout.capabilities.canFinish}
			<div class="finish-bar">
				<ConfirmForm
					action="?/finish"
					fields={{ workoutId: workout.id }}
					question="Finish this session?"
					consequence={finishConsequence}
					confirmLabel="Finish now"
					class="finish"
				>
					Finish Training Session
				</ConfirmForm>
			</div>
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
	.start-card :global(form) {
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
	.finish-bar {
		position: fixed;
		right: 0;
		bottom: 0;
		left: 0;
		z-index: 30;
		padding: 0.8rem max(1rem, calc((100vw - 760px) / 2));
		background: linear-gradient(0deg, #07100c 70%, transparent);
	}
	.finish-bar :global(.finish) {
		width: 100%;
		min-height: 3.4rem;
		border: 1px solid rgba(255, 122, 69, 0.35);
		border-radius: 0.9rem;
		background: #27150f;
		color: #ff9a70;
		font-weight: 900;
	}
	@media (max-width: 540px) {
		.live-heading {
			align-items: start;
		}
		.start-card {
			padding: 1.4rem;
		}
	}
</style>
