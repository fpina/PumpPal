import { logOperationalFailure } from '$lib/server/operational-log';
import { trainingQueries } from '$lib/server/training';
import { requireAthleteId } from '$lib/server/workout-route';
import { error } from '@sveltejs/kit';
import { z } from 'zod';
import type { PageServerLoad } from './$types';

const PAGE_SIZE = 24;

export const load: PageServerLoad = async ({ locals, url }) => {
	const athleteId = requireAthleteId(locals);
	const pages = z.coerce
		.number()
		.int()
		.min(1)
		.max(500)
		.catch(1)
		.parse(url.searchParams.get('pages'));

	try {
		const [active, workouts, total] = await Promise.all([
			trainingQueries.listPrescriptions(athleteId, { activeOnly: true }),
			trainingQueries.listPrescriptions(athleteId, { limit: pages * PAGE_SIZE }),
			trainingQueries.countPrescriptions(athleteId)
		]);
		return { active, workouts, total, pages };
	} catch (cause) {
		logOperationalFailure('workout.list', cause);
		throw error(500, 'Could not load your workouts.');
	}
};
