import { say } from '$lib/i18n/message';
import { storedMuscleGroup } from '$lib/i18n/muscle-group';
import { logOperationalFailure } from '$lib/server/operational-log';
import { targetSuggestions, trainingQueries } from '$lib/server/training';
import { builderAction, setWorkingTargetAction } from '$lib/server/workout-builder-action';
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
		throw error(404, say('Workout not found.'));
	}

	let workout;
	let availableExercises;
	let setDefaults;
	try {
		[workout, availableExercises, setDefaults] = await Promise.all([
			trainingQueries.get(athleteId, workoutId),
			trainingQueries.listAvailableExercises(athleteId),
			trainingQueries.newestSetTarget(athleteId)
		]);
	} catch (cause) {
		logOperationalFailure('workout.load', cause);
		throw error(500, say('Could not load this workout.'));
	}

	if (!workout) {
		throw error(404, say('Workout not found.'));
	}

	// Suggestions are optional, so a failure to make them must not keep an Athlete from planning.
	const suggestions: TargetSuggestions = workout.capabilities.canStart
		? await targetSuggestions.forPrescription(athleteId, workout).catch((cause) => {
				logOperationalFailure('workout.suggest_targets', cause);
				return {};
			})
		: {};

	return { workout, availableExercises, setDefaults, suggestions, repeatToken: randomUUID() };
};

const FINISHED = say('You have finished this workout, so its plan can no longer change.');
const EXERCISE_NOT_FOUND = say('That exercise is no longer in this workout.');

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
			invalidTransition: 'This workout cannot be repeated.',
			conflict:
				'This workout was already repeated for another day. Reload the page to repeat it again.',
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
			invalidTransition: 'This workout has recorded sets, so it can no longer be deleted.',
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
		command: ({ muscleGroup, ...input }, workoutId) => ({
			type: 'create_custom_exercise',
			prescriptionId: workoutId,
			muscleGroup: muscleGroup && storedMuscleGroup(muscleGroup),
			...input
		}),
		messages: {
			invalid: 'Check the new exercise details.',
			notFound: 'Workout not found.',
			invalidTransition: FINISHED,
			conflict: 'You already have an exercise with that name.',
			operational: 'Could not create that exercise. Please try again.',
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
			invalid: 'Invalid exercise.',
			notFound: EXERCISE_NOT_FOUND,
			invalidTransition: 'This exercise has recorded sets, so it can no longer be removed.',
			operational: 'Could not remove that exercise. Please try again.',
			done: 'Exercise removed.'
		}
	}),

	setWorkingTarget: setWorkingTargetAction('Sets updated.'),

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
			conflict: 'The sets have changed. Add these if they are still missing.',
			operational: 'Could not add that. Please try again.',
			done: 'Sets updated.'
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
			invalidTransition: 'This set is already recorded, so it can no longer be edited.',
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
			invalidTransition: 'This set is already recorded, so it can no longer be deleted.',
			operational: 'Could not delete that set. Please try again.',
			done: 'Set deleted.'
		}
	})
} satisfies Actions;
