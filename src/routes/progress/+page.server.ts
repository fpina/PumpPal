import { say } from '$lib/i18n/message';
import { athleteToday } from '$lib/server/athlete-clock';
import { logOperationalFailure } from '$lib/server/operational-log';
import { trainingHistory } from '$lib/server/training';
import { requireAthleteId } from '$lib/server/workout-route';
import {
	exerciseProgress,
	preferredUnit,
	progressRanges,
	strengthTrend,
	trainingProgress,
	within
} from '$lib/training/domain/training-progress';
import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

const RECENT_SESSIONS = 8;

export const load: PageServerLoad = async ({ locals, url, cookies }) => {
	const athleteId = requireAthleteId(locals);

	let history;
	try {
		history = await trainingHistory.forAthlete(athleteId);
	} catch (cause) {
		logOperationalFailure('progress.load', cause);
		throw error(500, say('Could not load your progress.'));
	}
	const { sets, exercises } = history;

	// Anything unknown in the address falls back to a default, so old links keep working.
	const range =
		progressRanges.find((candidate) => candidate === url.searchParams.get('range')) ?? '4-weeks';
	const requestedUnit = url.searchParams.get('unit');
	const unit =
		requestedUnit === 'kg' || requestedUnit === 'lb' ? requestedUnit : preferredUnit(sets);
	const summary = trainingProgress(sets, range, athleteToday(cookies));

	const exercise =
		exercises.find(({ id }) => String(id) === url.searchParams.get('exercise')) ??
		exercises.find(({ id }) => id === sets.at(-1)?.exerciseId);
	const exerciseSets = sets.filter(({ exerciseId }) => exerciseId === exercise?.id);

	const inRange = exerciseProgress(exerciseSets.filter(within(summary.period)));

	return {
		range,
		unit,
		summary,
		lastTrained: sets.at(-1)?.date ?? null,
		exercises,
		selected: exercise && {
			exercise,
			bestLoad: inRange.bestLoad,
			bestEstimatedMax: inRange.bestEstimatedMax,
			mostReps: inRange.mostReps,
			sessionCount: inRange.sessions.length,
			recentSessions: inRange.sessions.slice(-RECENT_SESSIONS).toReversed(),
			trend: strengthTrend(inRange.sessions),
			allTimeEstimatedMax: exerciseProgress(exerciseSets).bestEstimatedMax,
			lastPerformed: exerciseSets.at(-1)!.date
		}
	};
};
