import type { SetView } from '$lib/training/application/read-models';
import { formatSetPerformance, type SetPerformance } from '$lib/training/domain/set-performance';
import { workingSets } from '$lib/training/domain/target-suggestion';

/** What accepting a suggested target would do to the sets of an exercise. */
export function suggestedChange(sets: SetView[], suggested: SetPerformance) {
	const targetText = formatSetPerformance(suggested);
	const working = workingSets(sets, (target) => target);
	return {
		targetText,
		/** The sets that would change. */
		working,
		/** Nothing to accept when the working sets already aim for it. */
		alreadyPlanned:
			working.length > 0 && working.every((target) => formatSetPerformance(target) === targetText)
	};
}
