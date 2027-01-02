import { addDays } from './calendar';
import { toKg, type SetPerformance, type WeightUnit } from './set-performance';

/**
 * The limits a Target Suggestion never crosses. `docs/target-suggestions.md` explains them; change
 * both together.
 */
export interface ProgressionPolicy {
	/** Sessions older than this say little about what an Athlete can do today. */
	recentDays: number;
	/** Sessions in a row that must reach every target before anything is added. */
	successesBeforeIncrease: number;
	/** The only amount of load ever added at once. */
	loadStep: Record<WeightUnit, number>;
	/** A load step larger than this share of the load is replaced by one more rep. */
	maxLoadIncrease: number;
	/** Reps are never raised beyond this. */
	maxReps: number;
	/** Sessions in a row that fall short before backing off. */
	missesBeforeBackOff: number;
	/** The share of the load to take off. */
	backOff: number;
	/** The reps to take off when the load cannot go down. */
	backOffReps: number;
}

export const defaultProgressionPolicy: ProgressionPolicy = {
	recentDays: 42,
	successesBeforeIncrease: 2,
	loadStep: { kg: 2.5, lb: 5 },
	maxLoadIncrease: 0.05,
	maxReps: 15,
	missesBeforeBackOff: 2,
	backOff: 0.1,
	backOffReps: 2
};

/** One Set Target of a finished Training Session with its Set Result, or null when skipped. */
export interface AttemptedSet {
	target: SetPerformance;
	result: SetPerformance | null;
}

export interface AttemptedSession {
	/** The Workout Date. */
	date: string;
	/** Every set of one exercise, in order. */
	sets: AttemptedSet[];
}

/** Why a target is suggested, or why none is. `sessions` are the ones in a row that say so. */
export type SuggestionReason =
	| { code: 'reached_load'; sessions: number; weight: number; weightUnit: WeightUnit }
	| {
			code: 'reached_step_too_large';
			sessions: number;
			weight: number;
			weightUnit: WeightUnit;
			step: number;
			maxLoadIncrease: number;
	  }
	| { code: 'reached_bodyweight'; sessions: number }
	| { code: 'reached_max_reps'; sessions: number; maxReps: number }
	| { code: 'reached_too_few_times'; sessions: number }
	| { code: 'missed_less_load'; sessions: number; backOff: number }
	| { code: 'missed_fewer_reps'; sessions: number }
	| { code: 'missed_at_minimum'; sessions: number }
	| { code: 'missed_once' }
	| { code: 'too_few_sessions'; sessions: number; needed: number; recentDays: number }
	| { code: 'mixed_rep_targets' }
	| { code: 'mixed_loads' };

type Advice = Pick<Suggested, 'kind' | 'target' | 'reason'>;

interface Suggested {
	kind: 'increase' | 'hold' | 'back_off';
	target: SetPerformance;
	/** How many sets the target was prescribed for last time. */
	setCount: number;
	reason: SuggestionReason;
}

export type TargetSuggestion = Suggested | { kind: 'none'; reason: SuggestionReason };

/** Plates rarely convert exactly between kg and lb, so loads this close count as equal. */
const SAME_LOAD = 0.01;

function loadKg({ weight, weightUnit }: SetPerformance) {
	return toKg(weight ?? 0, weightUnit);
}

function reachesLoad(performed: SetPerformance, wanted: SetPerformance) {
	return loadKg(performed) >= loadKg(wanted) * (1 - SAME_LOAD);
}

function isAbove(performed: SetPerformance, warmUp: SetPerformance | null) {
	return warmUp === null || !reachesLoad(warmUp, performed);
}

/** Loads have two decimals, which binary fractions cannot add up exactly. */
function roundLoad(weight: number) {
	return Math.round(weight * 100) / 100;
}

/** The sets at the heaviest prescribed load. Lighter ones are warm-ups and are left alone. */
export function workingSets<T>(sets: readonly T[], targetOf: (set: T) => SetPerformance): T[] {
	const heaviest = Math.max(0, ...sets.map((set) => loadKg(targetOf(set))));
	return sets.filter((set) => loadKg(targetOf(set)) >= heaviest * (1 - SAME_LOAD));
}

function lightest(sets: SetPerformance[]) {
	return sets.reduce((low, set) => (loadKg(set) < loadKg(low) ? set : low));
}

function heaviest(sets: SetPerformance[]) {
	return sets.reduce((high, set) => (loadKg(set) > loadKg(high) ? set : high));
}

interface Attempt {
	target: SetPerformance;
	/** The heaviest warm-up. At or below it, a working set would become a warm-up itself. */
	warmUp: SetPerformance | null;
	setCount: number;
	/** Every working set reached its reps at its load. */
	reachedTarget: boolean;
	/** The load to continue from, which is what was lifted rather than what was planned. */
	load: SetPerformance;
	/** The fewest reps in any working set. */
	fewestReps: number;
	oneRepTarget: boolean;
}

/** Without a Set Result for a working set, a session says nothing about how the exercise went. */
function wasTrained({ sets }: AttemptedSession) {
	return workingSets(sets, ({ target }) => target).some(({ result }) => result !== null);
}

function assess({ sets }: AttemptedSession): Attempt {
	const working = workingSets(sets, ({ target }) => target);
	const { target } = working[0];
	const warmUps = sets.filter((set) => !working.includes(set)).map((set) => set.target);
	const warmUp = warmUps.length > 0 ? heaviest(warmUps) : null;
	const results = working.flatMap(({ result }) => (result && result.reps > 0 ? [result] : []));
	const reachedTarget = working.every(
		(set) => set.result && set.result.reps >= set.target.reps && reachesLoad(set.result, set.target)
	);

	let load = target;
	if (reachedTarget && results.length > 0) load = lightest(results);
	else if (results.length > 0) {
		const lifted = heaviest(results);
		if (!reachesLoad(lifted, target) && isAbove(lifted, warmUp)) load = lifted;
	}

	return {
		target,
		warmUp,
		setCount: working.length,
		reachedTarget,
		load,
		fewestReps: Math.min(...working.map(({ result }) => result?.reps ?? 0)),
		oneRepTarget: target.reps > 0 && working.every((set) => set.target.reps === target.reps)
	};
}

function countWhile<T>(items: T[], matches: (item: T) => boolean) {
	const end = items.findIndex((item) => !matches(item));
	return end < 0 ? items.length : end;
}

function increase({ load, target: { reps } }: Attempt, policy: ProgressionPolicy): Advice {
	const { weight, weightUnit } = load;
	const sessions = policy.successesBeforeIncrease;
	const step = policy.loadStep[weightUnit];
	if (weight !== null && step <= weight * policy.maxLoadIncrease) {
		return {
			kind: 'increase',
			target: { reps, weight: roundLoad(weight + step), weightUnit },
			reason: { code: 'reached_load', sessions, weight, weightUnit }
		};
	}
	if (reps < policy.maxReps) {
		return {
			kind: 'increase',
			target: { reps: reps + 1, weight, weightUnit },
			reason:
				weight === null
					? { code: 'reached_bodyweight', sessions }
					: {
							code: 'reached_step_too_large',
							sessions,
							weight,
							weightUnit,
							step,
							maxLoadIncrease: policy.maxLoadIncrease
						}
		};
	}
	return {
		kind: 'hold',
		target: { reps, weight, weightUnit },
		reason: { code: 'reached_max_reps', sessions, maxReps: policy.maxReps }
	};
}

function backOff({ load, warmUp, target: { reps } }: Attempt, policy: ProgressionPolicy): Advice {
	const { weight, weightUnit } = load;
	const sessions = policy.missesBeforeBackOff;
	const step = policy.loadStep[weightUnit];
	const lighter = Math.floor(roundLoad((weight ?? 0) * (1 - policy.backOff)) / step) * step;
	if (
		weight !== null &&
		lighter > 0 &&
		// Rounding down to a step must not turn a small cut into a large one.
		lighter >= weight * (1 - 2 * policy.backOff) &&
		isAbove({ ...load, weight: lighter }, warmUp)
	) {
		return {
			kind: 'back_off',
			target: { reps, weight: lighter, weightUnit },
			reason: { code: 'missed_less_load', sessions, backOff: policy.backOff }
		};
	}
	const fewer = Math.max(1, reps - policy.backOffReps);
	return {
		kind: fewer < reps ? 'back_off' : 'hold',
		target: { reps: fewer, weight, weightUnit },
		reason: { code: fewer < reps ? 'missed_fewer_reps' : 'missed_at_minimum', sessions }
	};
}

/**
 * Suggests what to aim for in the next session of one exercise. `sessions` are the finished ones,
 * latest first; `date` is the Workout Date being planned. The same input always gives the same
 * answer.
 */
export function suggestTarget(
	sessions: readonly AttemptedSession[],
	date: string,
	policy: ProgressionPolicy = defaultProgressionPolicy
): TargetSuggestion {
	const oldest = addDays(date, -policy.recentDays);
	const recent = sessions.filter(
		(session) => session.date >= oldest && session.date <= date && wasTrained(session)
	);
	const needed = policy.successesBeforeIncrease;
	if (recent.length < needed) {
		return {
			kind: 'none',
			reason: {
				code: 'too_few_sessions',
				sessions: recent.length,
				needed,
				recentDays: policy.recentDays
			}
		};
	}

	const attempts = recent.map(assess);
	const [latest] = attempts;
	const evidence = attempts.slice(0, needed);
	if (evidence.some(({ oneRepTarget }) => !oneRepTarget)) {
		return {
			kind: 'none',
			reason: { code: 'mixed_rep_targets' }
		};
	}
	if (evidence.some(({ load }) => (load.weight === null) !== (latest.load.weight === null))) {
		return {
			kind: 'none',
			reason: { code: 'mixed_loads' }
		};
	}

	const { setCount } = latest;
	if (!latest.reachedTarget) {
		const misses = countWhile(attempts, ({ reachedTarget }) => !reachedTarget);
		if (misses >= policy.missesBeforeBackOff) return { ...backOff(latest, policy), setCount };
		return {
			kind: 'hold',
			target: { ...latest.load, reps: latest.target.reps },
			setCount,
			reason: { code: 'missed_once' }
		};
	}

	const successes = countWhile(
		attempts,
		({ reachedTarget, load, fewestReps }) =>
			reachedTarget && reachesLoad(load, latest.load) && fewestReps >= latest.target.reps
	);
	if (successes >= needed) return { ...increase(latest, policy), setCount };
	return {
		kind: 'hold',
		target: { ...latest.load, reps: latest.target.reps },
		setCount,
		reason: { code: 'reached_too_few_times', sessions: successes }
	};
}
