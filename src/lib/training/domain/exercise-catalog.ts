import type { AthleteId } from './athlete-id';

export interface CustomExercise {
	readonly name: string;
	/** What makes the name unique among an Athlete's Custom Exercises. */
	readonly normalizedName: string;
	readonly muscleGroup: string | null;
	readonly description: string | null;
}

export function customExercise(details: {
	name: string;
	muscleGroup?: string | null;
	description?: string | null;
}): CustomExercise {
	const name = details.name.trim().replace(/\s+/gu, ' ');
	return {
		name,
		normalizedName: name.toLowerCase(),
		muscleGroup: details.muscleGroup || null,
		description: details.description || null
	};
}

/** A Catalog Exercise has no owner and is visible to everyone. */
export function isVisibleTo(athleteId: AthleteId, exercise: { ownerId: string | null }) {
	return exercise.ownerId === null || exercise.ownerId === athleteId;
}
