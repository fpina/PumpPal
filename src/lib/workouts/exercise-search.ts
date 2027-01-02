import type { I18n } from '$lib/i18n';
import type { CatalogEntry } from '$lib/training/application/read-models';
import { normalizeName } from '$lib/training/domain/exercise-catalog';

/** An exercise with the names it has in the language of the Athlete. */
export interface SearchableExercise extends CatalogEntry {
	label: string;
	groupLabel: string | null;
}

export const withLabels = (
	catalog: CatalogEntry[],
	{ exercise, muscleGroup }: Pick<I18n, 'exercise' | 'muscleGroup'>
): SearchableExercise[] =>
	catalog.map((entry) => ({
		...entry,
		label: exercise(entry.name),
		groupLabel: entry.muscleGroup && muscleGroup(entry.muscleGroup)
	}));

/** "Pull-up" is found by "pullup" and "pull up", and "Tríceps" by "triceps". */
const searchable = (text: string) =>
	normalizeName(text)
		.normalize('NFD')
		.replace(/[\p{M}\-'’]/gu, '');

/** "Back squat" is found by "squats", too. */
const words = (query: string) =>
	searchable(query)
		.split(' ')
		.map((word) => (word.length > 2 ? word.replace(/s$/, '') : word));

/** "Elevações" is found by "elevação", too. */
const withSingulars = (text: string) => `${text} ${text.replace(/oes\b/g, 'ao')}`;

export function searchExercises(catalog: SearchableExercise[], query: string, muscleGroup = '') {
	return catalog.filter((exercise) => {
		const { name, label, groupLabel } = exercise;
		const text = withSingulars(
			searchable([name, label, exercise.muscleGroup, groupLabel].filter(Boolean).join(' '))
		);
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
export function isNewExercise(catalog: SearchableExercise[], query: string) {
	const wanted = normalizeName(query);
	return (
		wanted.length >= 2 &&
		!catalog.some(({ name, label, muscleGroup, groupLabel }) =>
			[name, label, muscleGroup, groupLabel].some(
				(known) => known && normalizeName(known) === wanted
			)
		)
	);
}
