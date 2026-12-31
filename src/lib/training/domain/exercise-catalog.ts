import type { AthleteId } from './athlete-id';

export interface CustomExercise {
	readonly name: string;
	/** What makes the name unique among an Athlete's Custom Exercises. */
	readonly normalizedName: string;
	readonly muscleGroup: string | null;
	readonly description: string | null;
}

const tidy = (name: string) => name.trim().replace(/\s+/gu, ' ');

/** Names that differ only in spacing or case are the same name. */
export const normalizeName = (name: string) => tidy(name).toLowerCase();

export function customExercise(details: {
	name: string;
	muscleGroup?: string | null;
	description?: string | null;
}): CustomExercise {
	return {
		name: tidy(details.name),
		normalizedName: normalizeName(details.name),
		muscleGroup: details.muscleGroup || null,
		description: details.description || null
	};
}

/** A Catalog Exercise has no owner and is visible to everyone. */
export function isVisibleTo(athleteId: AthleteId, exercise: { ownerId: string | null }) {
	return exercise.ownerId === null || exercise.ownerId === athleteId;
}
