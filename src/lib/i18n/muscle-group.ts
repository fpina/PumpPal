import { normalizeName } from '$lib/training/domain/exercise-catalog';
import { portugueseMuscleGroups } from './portuguese';

/** The name a muscle group is stored under, so that "Peito" and "Chest" stay one group. */
export function storedMuscleGroup(name: string) {
	const known = Object.entries(portugueseMuscleGroups).find(
		([, portuguese]) => normalizeName(portuguese) === normalizeName(name)
	);
	return known ? known[0] : name;
}
