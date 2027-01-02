import { say, type Text } from '$lib/i18n/message';
import { logOperationalFailure } from '$lib/server/operational-log';
import {
	previousPerformance,
	targetSuggestions,
	trainingQueries,
	trainingSessions
} from '$lib/server/training';
import type { TransitionOutcome } from '$lib/training/application/training-session-commands';
import type { TargetSuggestions } from '$lib/training/application/read-models';
import type { AthleteId } from '$lib/training/domain/athlete-id';
import { setWorkingTargetAction } from '$lib/server/workout-builder-action';
import { positiveRouteId, requireAthleteId } from '$lib/server/workout-route';
import {
	liveSetSchema,
	setMutationSchema,
	workoutMutationSchema
} from '$lib/types/workout.validation';
import { error, fail, redirect } from '@sveltejs/kit';
import { z } from 'zod';
import type { Actions, PageServerLoad, RequestEvent } from './$types';

const ALREADY_RECORDED = say('This set is already recorded, so nothing was changed.');

interface TransitionAction<S extends z.ZodObject> {
	/** The name in the operational log. */
	operation: string;
	/** Its keys are the form fields that are read. */
	schema: S;
	command: (
		athleteId: AthleteId,
		workoutId: number,
		input: z.infer<S>
	) => Promise<TransitionOutcome<string>>;
	/** What the Athlete reads. */
	messages: { invalid: Text; rejected: Text; operational: Text };
	/** Opens the live page, for a form that is on another page too. */
	opensSession?: boolean;
}

/** One form action of the live page: read the form, run one Training Session command, report. */
function transitionAction<S extends z.ZodObject>({
	operation,
	schema,
	command,
	messages,
	opensSession = false
}: TransitionAction<S>) {
	return async ({ request, params, locals }: RequestEvent) => {
		const athleteId = requireAthleteId(locals);
		const workoutId = positiveRouteId(params.workoutId);
		const formData = await request.formData();
		const input = schema.safeParse(
			Object.fromEntries(Object.keys(schema.shape).map((field) => [field, formData.get(field)]))
		);
		// A form that names its workout must name the one it was submitted to.
		if (
			!workoutId ||
			!input.success ||
			('workoutId' in input.data && input.data.workoutId !== workoutId)
		) {
			return fail(400, { success: false, message: messages.invalid });
		}
		let outcome;
		try {
			outcome = await command(athleteId, workoutId, input.data);
		} catch (cause) {
			logOperationalFailure(operation, cause);
			return fail(500, { success: false, message: messages.operational });
		}
		if (outcome.ok) {
			if (opensSession) redirect(303, `/workouts/${workoutId}/live`);
			return { success: true, message: '' as const };
		}
		const status = outcome.code === 'not_found' ? 404 : 409;
		const message = outcome.code === 'already_recorded' ? ALREADY_RECORDED : messages.rejected;
		// The set is named so that the page can say this next to it.
		const setId = 'setId' in input.data ? Number(input.data.setId) : null;
		return fail(status, { success: false, message, setId });
	};
}

export const load: PageServerLoad = async ({ params, locals }) => {
	const athleteId = requireAthleteId(locals);
	const workoutId = positiveRouteId(params.workoutId);
	if (!workoutId) throw error(404, say('Workout not found.'));
	let workout;
	try {
		workout = await trainingQueries.get(athleteId, workoutId);
	} catch (cause) {
		logOperationalFailure('training_session.load', cause);
		throw error(500, say('Could not load this workout.'));
	}
	if (!workout) throw error(404, say('Workout not found.'));
	if (workout.lifecycle !== 'active') {
		return { workout, performance: null, suggestions: {} as TargetSuggestions };
	}

	// Both are training aids: losing them must not stop the Athlete from recording sets.
	const [performance, suggestions] = await Promise.all([
		previousPerformance.forSession(athleteId, workout).catch((cause) => {
			logOperationalFailure('previous_performance.load', cause);
			return null;
		}),
		targetSuggestions.forPrescription(athleteId, workout).catch((cause): TargetSuggestions => {
			logOperationalFailure('workout.suggest_targets', cause);
			return {};
		})
	]);
	return { workout, performance, suggestions };
};

export const actions = {
	start: transitionAction({
		operation: 'training_session.start',
		schema: workoutMutationSchema,
		command: trainingSessions.start,
		opensSession: true,
		messages: {
			invalid: 'Invalid workout.',
			rejected: 'This workout cannot be started.',
			operational: 'Could not start this workout. Please try again.'
		}
	}),
	reopen: transitionAction({
		operation: 'training_session.reopen',
		schema: workoutMutationSchema,
		command: trainingSessions.reopen,
		messages: {
			invalid: 'Invalid workout.',
			rejected: 'This workout cannot be continued.',
			operational: 'Could not continue this workout. Please try again.'
		}
	}),
	finish: transitionAction({
		operation: 'training_session.finish',
		schema: workoutMutationSchema,
		command: trainingSessions.finish,
		messages: {
			invalid: 'Invalid workout.',
			rejected: 'This workout is not running, so it cannot be finished.',
			operational: 'Could not finish this workout. Please try again.'
		}
	}),
	// The page shows the new targets, so there is nothing to say.
	setWorkingTarget: setWorkingTargetAction(''),
	activateSetTarget: transitionAction({
		operation: 'training_session.activate_set_target',
		schema: setMutationSchema,
		command: (athleteId, workoutId, { setId }) =>
			trainingSessions.activateSetTarget(athleteId, workoutId, setId),
		messages: {
			invalid: 'Invalid set.',
			rejected: 'You cannot switch to that set now.',
			operational: 'Could not switch to that set. Please try again.'
		}
	}),
	recordSetResult: transitionAction({
		operation: 'training_session.record_set_result',
		schema: liveSetSchema,
		command: (athleteId, workoutId, { setId, ...result }) =>
			trainingSessions.recordSetResult(athleteId, workoutId, { setTargetId: setId, ...result }),
		messages: {
			invalid: 'Check the reps and load.',
			rejected: 'This set is no longer open, so it was not recorded.',
			operational: 'Could not record that set. Please try again.'
		}
	}),
	skipSetTarget: transitionAction({
		operation: 'training_session.skip_set_target',
		schema: setMutationSchema,
		command: (athleteId, workoutId, { setId }) =>
			trainingSessions.skipSetTarget(athleteId, workoutId, setId),
		messages: {
			invalid: 'Invalid set.',
			rejected: 'That set cannot be skipped.',
			operational: 'Could not skip that set. Please try again.'
		}
	}),
	undoSetResult: transitionAction({
		operation: 'training_session.undo_set_result',
		schema: setMutationSchema,
		command: (athleteId, workoutId, { setId }) =>
			trainingSessions.undoSetResult(athleteId, workoutId, setId),
		messages: {
			invalid: 'Invalid set.',
			rejected: 'Only the set you recorded last can be undone.',
			operational: 'Could not undo that set. Please try again.'
		}
	}),
	dismissRest: transitionAction({
		operation: 'training_session.dismiss_rest',
		schema: z.object({}),
		command: trainingSessions.dismissRest,
		messages: {
			invalid: 'Invalid workout.',
			rejected: 'The rest timer cannot be dismissed.',
			operational: 'Could not dismiss the rest timer. Please try again.'
		}
	})
} satisfies Actions;
