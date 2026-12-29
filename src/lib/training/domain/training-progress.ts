import { addDays, daysBetween, startOfWeek } from './calendar';
import {
	estimatedMaxKg,
	personalBestKind,
	toKg,
	type SetPerformance,
	type WeightUnit
} from './set-performance';

/** One Set Result with what is needed to place it in an Athlete's history. */
export interface PerformedSet extends SetPerformance {
	exerciseId: number;
	/** The Training Session. */
	sessionId: number;
	sessionFinished: boolean;
	/** The Workout Date. */
	date: string;
}

export const progressRanges = ['4-weeks', '12-weeks', 'all-time'] as const;
export type ProgressRange = (typeof progressRanges)[number];

export interface Period {
	/** Always a Monday. */
	from: string;
	/** Always a Sunday, so the week in progress is included. */
	to: string;
}

export interface VolumeBar {
	from: string;
	to: string;
	/** Weekly average when the bar covers several weeks. */
	kgPerWeek: number;
	inProgress: boolean;
}

export interface SessionPerformance {
	sessionId: number;
	date: string;
	setCount: number;
	volumeKg: number;
	/** The set with the highest estimated max, or with the most reps when none has a load. */
	topSet: SetPerformance;
	estimatedMaxKg: number;
}

export interface ExerciseProgress {
	bestLoad: SetPerformance | null;
	bestEstimatedMax: { kg: number; set: SetPerformance } | null;
	mostReps: SetPerformance | null;
	/** Oldest first. */
	sessions: SessionPerformance[];
}

export interface TrainingProgress {
	period: Period;
	completedWorkouts: number;
	workoutsPerWeek: number;
	volumeKg: number;
	personalBests: number;
	/** Completed sets that count for nothing in the volume, because they have no load. */
	setsWithoutLoad: number;
	weeksPerBar: number;
	bars: VolumeBar[];
}

const MAX_BARS = 52;
const MAX_TREND_POINTS = 60;
/** How many weeks one bar or point may stand for: a week, about a month, a quarter, a year. */
const WEEKS_PER_MARK = [1, 4, 13, 52];

/** Load multiplied by reps. A set without a load has no volume, because bodyweight is unknown. */
export function volumeKg({ reps, weight, weightUnit }: SetPerformance) {
	return weight === null ? 0 : reps * toKg(weight, weightUnit);
}

function sum(values: number[]) {
	return values.reduce((total, value) => total + value, 0);
}

/** `today` is the Athlete's own calendar day. */
export function progressPeriod(
	range: ProgressRange,
	today: string,
	sets: readonly PerformedSet[]
): Period {
	const thisWeek = startOfWeek(today);
	if (range !== 'all-time') {
		const weeks = range === '4-weeks' ? 4 : 12;
		return { from: addDays(thisWeek, -7 * (weeks - 1)), to: addDays(thisWeek, 6) };
	}
	// An Athlete may give a session any Workout Date, so results can lie past today.
	let from = thisWeek;
	let last = today;
	for (const { date } of sets) {
		if (date < from) from = startOfWeek(date);
		if (date > last) last = date;
	}
	return { from, to: addDays(startOfWeek(last), 6) };
}

export function within({ from, to }: Period) {
	return ({ date }: { date: string }) => date >= from && date <= to;
}

function weekCount({ from, to }: Period) {
	return (daysBetween(from, to) + 1) / 7;
}

/**
 * The sets that were a Personal Best when they were performed. Expects one Athlete's whole history,
 * oldest first. The first session of an exercise sets the baseline, so nothing in it counts.
 */
export function personalBests<T extends PerformedSet>(history: readonly T[]): T[] {
	interface Bests {
		firstSession: number;
		/** The most reps at each load, which is all a Personal Best depends on. */
		byLoad: Map<string, SetPerformance>;
	}
	const exercises = new Map<number, Bests>();
	return history.filter((set) => {
		const bests = exercises.get(set.exerciseId) ?? {
			firstSession: set.sessionId,
			byLoad: new Map()
		};
		const isBest =
			set.sessionId !== bests.firstSession &&
			personalBestKind(set, [...bests.byLoad.values()]) !== null;

		const load = `${set.weight} ${set.weightUnit}`;
		// A session without a single rep is no baseline to beat.
		if (set.reps > 0) {
			exercises.set(set.exerciseId, bests);
			if (set.reps > (bests.byLoad.get(load)?.reps ?? 0)) bests.byLoad.set(load, set);
		}
		return isBest;
	});
}

function volumeBars(sets: readonly PerformedSet[], period: Period, today: string) {
	const weeks = weekCount(period);
	const weeksPerBar =
		WEEKS_PER_MARK.find((candidate) => weeks / candidate <= MAX_BARS) ??
		// Half a century or more: whole years, as many as it takes.
		52 * Math.ceil(weeks / 52 / MAX_BARS);
	// Counted back from the end, so the latest bars are always whole.
	const count = Math.ceil(weeks / weeksPerBar);
	const totals = new Array<number>(count).fill(0);
	const barOf = (date: string) =>
		count - 1 - Math.floor(daysBetween(date, period.to) / (7 * weeksPerBar));
	for (const set of sets) totals[barOf(set.date)] += volumeKg(set);

	const bars = totals.map((total, index): VolumeBar => {
		const to = addDays(period.to, -7 * weeksPerBar * (count - 1 - index));
		const start = addDays(to, 1 - 7 * weeksPerBar);
		const from = start < period.from ? period.from : start;
		return {
			from,
			to,
			kgPerWeek: total / weekCount({ from, to }),
			inProgress: from <= today && today <= to
		};
	});
	return { weeksPerBar, bars };
}

/** `history` is one Athlete's every Set Result, oldest first. */
export function trainingProgress(
	history: readonly PerformedSet[],
	range: ProgressRange,
	today: string
): TrainingProgress {
	const period = progressPeriod(range, today, history);
	const sets = history.filter(within(period));
	const workouts = new Set(sets.filter((set) => set.sessionFinished).map((set) => set.sessionId));

	// Weeks before the Athlete began are not weeks without training.
	const firstDate = history.reduce((first, { date }) => (date < first ? date : first), period.to);
	const trainedFrom = startOfWeek(firstDate < period.from ? period.from : firstDate);

	return {
		period,
		completedWorkouts: workouts.size,
		workoutsPerWeek: workouts.size / weekCount({ from: trainedFrom, to: period.to }),
		volumeKg: sum(sets.map(volumeKg)),
		personalBests: personalBests(history).filter(within(period)).length,
		setsWithoutLoad: sets.filter(({ weight }) => weight === null).length,
		...volumeBars(sets, period, today)
	};
}

function highest<T>(items: readonly T[], value: (item: T) => number): T | null {
	let best: T | null = null;
	for (const item of items) if (value(item) > (best ? value(best) : 0)) best = item;
	return best;
}

/** Expects the sets of one exercise, oldest first. */
export function exerciseProgress(sets: readonly PerformedSet[]): ExerciseProgress {
	const performed = sets.filter(({ reps }) => reps > 0);
	const strongest = highest(performed, estimatedMaxKg);
	const mostReps = highest(performed, ({ reps }) => reps);

	const sessions = new Map<number, PerformedSet[]>();
	for (const set of sets) {
		const session = sessions.get(set.sessionId);
		if (session) session.push(set);
		else sessions.set(set.sessionId, [set]);
	}
	return {
		bestLoad: highest(performed, ({ weight, weightUnit }) => toKg(weight ?? 0, weightUnit)),
		bestEstimatedMax: strongest && { kg: estimatedMaxKg(strongest), set: strongest },
		mostReps,
		sessions: [...sessions].map(([sessionId, entries]) => {
			const topSet =
				highest(entries, estimatedMaxKg) ?? highest(entries, ({ reps }) => reps) ?? entries[0];
			return {
				sessionId,
				date: entries[0].date,
				setCount: entries.length,
				volumeKg: sum(entries.map(volumeKg)),
				topSet,
				estimatedMaxKg: estimatedMaxKg(topSet)
			};
		})
	};
}

export interface StrengthTrend {
	/** Null when every session is a point of its own. */
	weeksPerPoint: number | null;
	/** Sessions with an estimated max, by Workout Date. */
	points: SessionPerformance[];
}

/** A long history keeps only the best session of each stretch of weeks, so the trend stays legible. */
export function strengthTrend(sessions: readonly SessionPerformance[]): StrengthTrend {
	const loaded = sessions
		.filter((session) => session.estimatedMaxKg > 0)
		.toSorted((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
	if (loaded.length <= MAX_TREND_POINTS) return { weeksPerPoint: null, points: loaded };

	const from = startOfWeek(loaded[0].date);
	const bestOfEach = (weeks: number) => {
		const best = new Map<number, SessionPerformance>();
		for (const session of loaded) {
			const stretch = Math.floor(daysBetween(from, session.date) / (7 * weeks));
			const current = best.get(stretch);
			if (!current || session.estimatedMaxKg > current.estimatedMaxKg) best.set(stretch, session);
		}
		return { weeksPerPoint: weeks, points: [...best.values()] };
	};
	const candidates = WEEKS_PER_MARK.map(bestOfEach);
	return candidates.find(({ points }) => points.length <= MAX_TREND_POINTS) ?? candidates.at(-1)!;
}

/** The unit most of the loads were recorded in. */
export function preferredUnit(sets: readonly SetPerformance[]): WeightUnit {
	const loaded = sets.filter(({ weight }) => weight !== null);
	const pounds = loaded.filter(({ weightUnit }) => weightUnit === 'lb').length;
	return pounds * 2 > loaded.length ? 'lb' : 'kg';
}
