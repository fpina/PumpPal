import { say } from '$lib/i18n/message';
import { logOperationalFailure } from '$lib/server/operational-log';
import { trainingQueries, trainingSessions, workoutBuilder } from '$lib/server/training';
import { requireAthleteId } from '$lib/server/workout-route';
import { createWorkoutSchema, repeatWorkoutSchema } from '$lib/types/workout.validation';
import { error, fail, redirect } from '@sveltejs/kit';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Actions, PageServerLoad } from './$types';

const PAGE_SIZE = 24;
/** Enough for an Athlete who alternates a few workouts, and few enough to choose at a glance. */
const REPEATABLE = 3;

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
		const [active, workouts, total, repeatable] = await Promise.all([
			trainingQueries.listPrescriptions(athleteId, { activeOnly: true }),
			trainingQueries.listPrescriptions(athleteId, { limit: pages * PAGE_SIZE }),
			trainingQueries.countPrescriptions(athleteId),
			trainingQueries.listRepeatable(athleteId, REPEATABLE)
		]);
		return {
			active,
			workouts,
			total,
			pages,
			// One token each, so that choosing another workout is never taken for a retry.
			repeatable: repeatable.map((workout) => ({ ...workout, repeatToken: randomUUID() }))
		};
	} catch (cause) {
		logOperationalFailure('workout.list', cause);
		throw error(500, say('Could not load your workouts.'));
	}
};

export const actions = {
	/** Opens a workout for the given day, ready for its first exercise. */
	create: async ({ request, locals }) => {
		const athleteId = requireAthleteId(locals);
		const input = createWorkoutSchema.safeParse(Object.fromEntries(await request.formData()));
		if (!input.success) return fail(400, { message: say('Could not start a workout.') });

		let prescriptionId;
		try {
			prescriptionId = await trainingQueries.findBlank(athleteId, input.data.date);
			if (prescriptionId === null) {
				const outcome = await workoutBuilder.execute(athleteId, {
					type: 'create_prescription',
					...input.data
				});
				if (!outcome.ok) {
					return fail(409, {
						message: say('That request has already been used. Please try again.')
					});
				}
				prescriptionId = outcome.prescriptionId;
			}
		} catch (cause) {
			logOperationalFailure('workout.create', cause);
			return fail(500, { message: say('Could not start a workout. Please try again.') });
		}
		redirect(303, `/workouts/${prescriptionId}`);
	},

	/**
	 * Repeats a workout and starts it. Both steps are harmless when repeated with the same token, so
	 * a retry finishes whatever an earlier attempt left undone.
	 */
	trainAgain: async ({ request, locals }) => {
		const athleteId = requireAthleteId(locals);
		const input = repeatWorkoutSchema.safeParse(Object.fromEntries(await request.formData()));
		if (!input.success) return fail(400, { message: say('Could not repeat this workout.') });
		const { workoutId, repeatToken, date } = input.data;

		let repeated;
		let started;
		try {
			repeated = await workoutBuilder.execute(athleteId, {
				type: 'repeat_prescription',
				prescriptionId: workoutId,
				repeatToken,
				date
			});
			if (repeated.ok) {
				started = await trainingSessions.start(athleteId, repeated.prescriptionId);
			}
		} catch (cause) {
			logOperationalFailure('workout.train_again', cause);
			return fail(500, { message: say('Could not start this workout. Please try again.') });
		}
		if (!repeated.ok) {
			return repeated.code === 'not_found'
				? fail(404, { message: say('Workout not found.') })
				: fail(409, { message: say('That request has already been used. Please try again.') });
		}
		if (!started?.ok) {
			return fail(409, {
				message: say('This workout has already been trained. Please try again.')
			});
		}
		redirect(303, `/workouts/${repeated.prescriptionId}/live`);
	}
} satisfies Actions;
