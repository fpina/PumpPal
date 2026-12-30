import { logOperationalFailure } from '$lib/server/operational-log';
import { targetSuggestions, trainingQueries } from '$lib/server/training';
import { builderAction } from '$lib/server/workout-builder-action';
import { positiveRouteId, requireAthleteId } from '$lib/server/workout-route';
import type { TargetSuggestions } from '$lib/training/application/read-models';
import {
	addExerciseSchema,
	addSetSchema,
	createExerciseSchema,
	moveExerciseSchema,
	repeatWorkoutSchema,
	setMutationSchema,
	updateSetSchema,
	updateWorkoutSchema,
	workingTargetSchema,
	workoutExerciseMutationSchema,
	workoutMutationSchema
} from '$lib/types/workout.validation';
import { error, redirect } from '@sveltejs/kit';
import { randomUUID } from 'node:crypto';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals }) => {
	const athleteId = requireAthleteId(locals);

	const workoutId = positiveRouteId(params.workoutId);
	if (!workoutId) {
		throw error(404, 'Workout not found.');
	}

	let workout;
	let availableExercises;
	try {
		[workout, availableExercises] = await Promise.all([
			trainingQueries.get(athleteId, workoutId),
			trainingQueries.listAvailableExercises(athleteId)
		]);
	} catch (cause) {
		logOperationalFailure('workout.load', cause);
		throw error(500, 'Could not load this workout.');
	}

	if (!workout) {
		throw error(404, 'Workout not found.');
	}

	// Suggestions are optional, so a failure to make them must not keep an Athlete from planning.
	const suggestions: TargetSuggestions = workout.capabilities.canStart
		? await targetSuggestions.forPrescription(athleteId, workout).catch((cause) => {
				logOperationalFailure('workout.suggest_targets', cause);
				return {};
			})
		: {};

	return { workout, availableExercises, suggestions, repeatToken: randomUUID() };
};

const FINISHED = 'Finished Workout Prescriptions cannot be edited.';
const EXERCISE_NOT_FOUND = 'Prescription Exercise not found.';

export const actions = {
	repeatWorkout: builderAction({
		intent: 'repeatWorkout',
		operation: 'workout.repeat',
		schema: repeatWorkoutSchema,
		command: ({ workoutId, repeatToken, date }) => ({
			type: 'repeat_prescription',
			prescriptionId: workoutId,
			repeatToken,
			date
		}),
		messages: {
			invalid: 'Could not repeat this workout.',
			notFound: 'Workout not found.',
			invalidTransition: 'This Workout Prescription cannot be repeated.',
			conflict: 'That repeat request has already been used.',
			operational: 'Could not repeat this workout. Please try again.',
			done: ({ prescriptionId }) => redirect(303, `/workouts/${prescriptionId}`)
		}
	}),

	updateWorkout: builderAction({
		intent: 'updateWorkout',
		operation: 'workout.update',
		schema: updateWorkoutSchema,
		command: ({ workoutId, ...details }) => ({
			type: 'update_prescription',
			prescriptionId: workoutId,
			...details
		}),
		messages: {
			invalid: 'Check the workout details.',
			notFound: 'Workout not found.',
			invalidTransition: FINISHED,
			operational: 'Could not update this workout. Please try again.',
			done: 'Workout updated.'
		}
	}),

	deleteWorkout: builderAction({
		intent: 'deleteWorkout',
		operation: 'workout.delete',
		schema: workoutMutationSchema,
		command: ({ workoutId }) => ({ type: 'delete_prescription', prescriptionId: workoutId }),
		messages: {
			invalid: 'Invalid workout.',
			notFound: 'Workout not found.',
			invalidTransition: 'This Workout Prescription can no longer be deleted.',
			operational: 'Could not delete this workout. Please try again.',
			done: () => redirect(303, '/')
		}
	}),

	addExercise: builderAction({
		intent: 'addExercise',
		operation: 'workout.add_exercise',
		schema: addExerciseSchema,
		command: (input, workoutId) => ({
			type: 'add_prescription_exercise',
			prescriptionId: workoutId,
			...input
		}),
		messages: {
			invalid: 'Choose a valid exercise.',
			notFound: 'Exercise not found.',
			invalidTransition: FINISHED,
			conflict: 'The exercises have changed. Add this one if it is still missing.',
			operational: 'Could not add that exercise. Please try again.',
			done: 'Exercise added.'
		}
	}),

	createExercise: builderAction({
		intent: 'createExercise',
		operation: 'workout.create_exercise',
		schema: createExerciseSchema,
		command: (input, workoutId) => ({
			type: 'create_custom_exercise',
			prescriptionId: workoutId,
			...input
		}),
		messages: {
			invalid: 'Check the new exercise details.',
			notFound: 'Workout not found.',
			invalidTransition: FINISHED,
			conflict: 'A Custom Exercise with that name already exists.',
			operational: 'Could not create that Custom Exercise. Please try again.',
			done: 'Exercise created and added.'
		}
	}),

	moveExercise: builderAction({
		intent: 'moveExercise',
		operation: 'workout.move_exercise',
		schema: moveExerciseSchema,
		command: ({ workoutExerciseId, order }) => ({
			type: 'move_prescription_exercise',
			prescriptionExerciseId: workoutExerciseId,
			order
		}),
		messages: {
			invalid: 'Invalid position.',
			notFound: EXERCISE_NOT_FOUND,
			invalidTransition: FINISHED,
			operational: 'Could not move that exercise. Please try again.',
			done: 'Exercise moved.'
		}
	}),

	removeExercise: builderAction({
		intent: 'removeExercise',
		operation: 'workout.remove_exercise',
		schema: workoutExerciseMutationSchema,
		command: ({ workoutExerciseId }) => ({
			type: 'remove_prescription_exercise',
			prescriptionExerciseId: workoutExerciseId
		}),
		messages: {
			invalid: 'Invalid Prescription Exercise.',
			notFound: EXERCISE_NOT_FOUND,
			invalidTransition: 'This Prescription Exercise can no longer be removed.',
			operational: 'Could not remove that exercise. Please try again.',
			done: 'Exercise removed.'
		}
	}),

	setWorkingTarget: builderAction({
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
			notFound: EXERCISE_NOT_FOUND,
			invalidTransition: 'These Set Targets can no longer be edited.',
			operational: 'Could not use that target. Please try again.',
			done: 'Set Targets updated.'
		}
	}),

	addSet: builderAction({
		intent: 'addSet',
		operation: 'workout.add_set',
		schema: addSetSchema,
		command: ({ workoutExerciseId, restTimeSeconds, ...target }) => ({
			type: 'add_set_target',
			prescriptionExerciseId: workoutExerciseId,
			restSeconds: restTimeSeconds,
			...target
		}),
		messages: {
			invalid: 'Check the set details.',
			notFound: EXERCISE_NOT_FOUND,
			invalidTransition: FINISHED,
			conflict: 'The sets have changed. Add this one if it is still missing.',
			operational: 'Could not save that set. Please try again.',
			done: 'Set added.'
		}
	}),

	updateSet: builderAction({
		intent: 'updateSet',
		operation: 'workout.update_set',
		schema: updateSetSchema,
		command: ({ setId, workoutExerciseId, restTimeSeconds, ...target }) => ({
			type: 'update_set_target',
			setTargetId: setId,
			prescriptionExerciseId: workoutExerciseId,
			restSeconds: restTimeSeconds,
			...target
		}),
		messages: {
			invalid: 'Check the set details.',
			notFound: 'Set not found.',
			invalidTransition: 'This Set Target can no longer be edited.',
			operational: 'Could not update that set. Please try again.',
			done: 'Set updated.'
		}
	}),

	deleteSet: builderAction({
		intent: 'deleteSet',
		operation: 'workout.delete_set',
		schema: setMutationSchema,
		command: ({ setId }) => ({ type: 'delete_set_target', setTargetId: setId }),
		messages: {
			invalid: 'Invalid set.',
			notFound: 'Set not found.',
			invalidTransition: 'This Set Target can no longer be deleted.',
			operational: 'Could not delete that set. Please try again.',
			done: 'Set deleted.'
		}
	})
} satisfies Actions;
