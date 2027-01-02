import { message, type Message, type Text } from '$lib/i18n/message';
import type { SetComparison } from '$lib/training/domain/set-performance';
import type { SuggestionReason } from '$lib/training/domain/target-suggestion';

/** How a set compares with the last time, such as "Up 2 reps". */
export function comparisonLabel(comparison: SetComparison): Text | Message {
	switch (comparison.change) {
		case 'none':
			return 'Same as last time';
		case 'no_reps':
			return 'No reps this time';
		case 'reps': {
			const { direction, amount: count } = comparison;
			if (direction === 'up')
				return message(count === 1 ? 'Up {count} rep' : 'Up {count} reps', { count });
			return message(count === 1 ? 'Down {count} rep' : 'Down {count} reps', { count });
		}
		case 'load': {
			const { direction, amount: weight, weightUnit: unit } = comparison;
			return message(direction === 'up' ? 'Up {weight} {unit}' : 'Down {weight} {unit}', {
				weight,
				unit
			});
		}
		case 'estimated_max':
			return message('Est. max up {weight} {unit}', {
				weight: comparison.amount,
				unit: comparison.weightUnit
			});
	}
}

function times(count: number) {
	if (count === 1) return message('once');
	return count === 2 ? message('twice') : message('{count} times', { count });
}

const percent = (share: number) => Math.round(share * 100);

/** Why a target is suggested, or why none is. */
export function suggestionReason(reason: SuggestionReason): Text | Message {
	switch (reason.code) {
		case 'reached_load':
			return message('All target reps completed {times} at {weight} {unit}.', {
				times: times(reason.sessions),
				weight: reason.weight,
				unit: reason.weightUnit
			});
		case 'reached_step_too_large':
			return message(
				'All target reps completed {times} at {weight} {unit}. Add a rep first: {step} {unit} more would be over {percent}%.',
				{
					times: times(reason.sessions),
					weight: reason.weight,
					unit: reason.weightUnit,
					step: reason.step,
					percent: percent(reason.maxLoadIncrease)
				}
			);
		case 'reached_bodyweight':
			return message('All target reps completed {times}.', { times: times(reason.sessions) });
		case 'reached_max_reps':
			return message(
				'All target reps completed {times}. PumpPal adds no reps beyond {reps}, so more load is your call.',
				{ times: times(reason.sessions), reps: reason.maxReps }
			);
		case 'reached_too_few_times':
			return message('All target reps completed {times}. Repeat it before adding more.', {
				times: times(reason.sessions)
			});
		case 'missed_less_load':
			return message(
				'Sets fell short of the target {times} in a row, so take about {percent}% off and build up again.',
				{ times: times(reason.sessions), percent: percent(reason.backOff) }
			);
		case 'missed_fewer_reps':
			return message('Sets fell short of the target {times} in a row, so aim for fewer reps.', {
				times: times(reason.sessions)
			});
		case 'missed_at_minimum':
			return message('Sets fell short of the target {times} in a row. Stay here for now.', {
				times: times(reason.sessions)
			});
		case 'missed_once':
			return 'Some sets fell short of the target last time, so stay here.';
		case 'too_few_sessions':
			return message(
				'Finish {needed} workouts with recorded sets of this exercise within {weeks} weeks to get one. So far: {count}.',
				{
					needed: reason.needed,
					weeks: Math.round(reason.recentDays / 7),
					count: reason.sessions
				}
			);
		case 'mixed_rep_targets':
			return 'Your heaviest sets had different rep targets, so there is no single one to build on.';
		case 'mixed_loads':
			return 'Recent workouts mix bodyweight and added load, so they cannot be compared.';
	}
}
