import type { CatalogEntry } from '$lib/training/application/read-models';
import { normalizeName } from '$lib/training/domain/exercise-catalog';

/** "Pull-up" is found by "pullup" and "pull up", and "Back squat" by "squats". */
const searchable = (text: string) => normalizeName(text).replace(/[-'’]/g, '');
const words = (query: string) =>
	searchable(query)
		.split(' ')
		.map((word) => (word.length > 2 ? word.replace(/s$/, '') : word));

export function searchExercises(catalog: CatalogEntry[], query: string, muscleGroup = '') {
	return catalog.filter((exercise) => {
		const text = searchable(`${exercise.name} ${exercise.muscleGroup ?? ''}`);
		return (
			(!muscleGroup || normalizeName(exercise.muscleGroup ?? '') === normalizeName(muscleGroup)) &&
			words(query).every((word) => text.includes(word))
		);
	});
}

/** Each muscle group once, however it was typed. */
export function muscleGroups(catalog: CatalogEntry[]) {
	const groups = new Map<string, string>();
	for (const { muscleGroup } of catalog) {
		if (!muscleGroup) continue;
		const key = normalizeName(muscleGroup);
		if (!groups.has(key)) groups.set(key, muscleGroup);
	}
	return [...groups.values()];
}

/** Whether the query can become a Custom Exercise: it names nothing that is there already. */
export function isNewExercise(catalog: CatalogEntry[], query: string) {
	const name = normalizeName(query);
	return (
		name.length >= 2 &&
		![...catalog.map((exercise) => exercise.name), ...muscleGroups(catalog)].some(
			(known) => normalizeName(known) === name
		)
	);
}
