import type { Text } from '$lib/i18n/message';
import type {
	WorkoutBuilderCommand,
	WorkoutBuilderOutcome
} from '$lib/training/application/workout-builder';
import { workingTargetSchema } from '$lib/types/workout.validation';
import { fail, type RequestEvent } from '@sveltejs/kit';
import type { z } from 'zod';
import { fieldErrors } from './field-errors';
import { logOperationalFailure } from './operational-log';
import { workoutBuilder } from './training';
import { positiveRouteId, requireAthleteId } from './workout-route';

type CommandType = WorkoutBuilderCommand['type'];

interface BuilderAction<S extends z.ZodObject, T extends CommandType> {
	/** Lets the page show the feedback at the form it belongs to. */
	intent: string;
	/** The name in the operational log. */
	operation: string;
	/** Its keys are the form fields that are read. */
	schema: S;
	command: (input: z.infer<S>, workoutId: number) => WorkoutBuilderCommand<T>;
	/** What the Athlete reads. */
	messages: {
		invalid: Text;
		notFound: Text;
		invalidTransition: Text;
		conflict?: Text;
		operational: Text;
		/** Or where to go next. */
		done: Text | '' | ((outcome: Extract<WorkoutBuilderOutcome<T>, { ok: true }>) => never);
	};
}

/** One form action of the workout page: read the form, run one Workout Builder command, report. */
export function builderAction<S extends z.ZodObject, T extends CommandType>({
	intent,
	operation,
	schema,
	command,
	messages
}: BuilderAction<S, T>) {
	return async ({
		request,
		locals,
		params
	}: Pick<RequestEvent<{ workoutId: string }>, 'request' | 'locals' | 'params'>) => {
		const athleteId = requireAthleteId(locals);
		const formData = await request.formData();
		const values: Record<string, string> = Object.fromEntries(
			Object.keys(schema.shape).map((field) => [field, String(formData.get(field) ?? '')])
		);
		const rejected = (
			status: number,
			message: Text,
			errors: Record<string, Text[] | undefined> = {}
		) => fail(status, { intent, success: false, message, errors, values });

		const workoutId = positiveRouteId(params.workoutId);
		const input = schema.safeParse(values);
		if (!input.success) {
			return rejected(400, messages.invalid, fieldErrors(input.error));
		}
		// A form that names its workout must name the one it was submitted to.
		if (!workoutId || ('workoutId' in input.data && input.data.workoutId !== workoutId)) {
			return rejected(400, messages.invalid);
		}

		let outcome;
		try {
			outcome = await workoutBuilder.execute<T>(athleteId, command(input.data, workoutId));
		} catch (cause) {
			logOperationalFailure(operation, cause);
			return rejected(500, messages.operational);
		}
		if (!outcome.ok) {
			if (outcome.code === 'not_found') return rejected(404, messages.notFound);
			const isConflict = outcome.code === 'conflict';
			return rejected(409, (isConflict && messages.conflict) || messages.invalidTransition);
		}
		if (typeof messages.done === 'function') return messages.done(outcome as never);
		return { intent, success: true, message: messages.done, errors: {}, values: {} };
	};
}

/** Accepts a Target Suggestion, while planning or while training. `done` is what the Athlete reads. */
export const setWorkingTargetAction = (done: Text | '') =>
	builderAction({
		intent: 'setWorkingTarget',
		operation: 'workout.set_working_target',
		schema: workingTargetSchema,
		command: ({ workoutExerciseId, ...target }) => ({
			type: 'set_working_target',
			prescriptionExerciseId: workoutExerciseId,
			...target
		}),
		messages: {
			invalid: 'Check the target.',
			notFound: 'That exercise is no longer in this workout.',
			invalidTransition: 'These sets can no longer be edited.',
			operational: 'Could not use that target. Please try again.',
			done
		}
	});
