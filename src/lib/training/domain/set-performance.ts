export type WeightUnit = 'kg' | 'lb';

/** The reps and load of one Set Target or Set Result. A null weight means bodyweight. */
export interface SetPerformance {
	readonly reps: number;
	readonly weight: number | null;
	readonly weightUnit: WeightUnit;
}

/** Creates only valid values, whatever the caller checked beforehand. */
export function setPerformance(
	reps: number,
	weight: number | null | undefined,
	weightUnit: WeightUnit | null | undefined
): SetPerformance {
	if (!Number.isInteger(reps) || reps < 0) throw new RangeError('Reps must be a whole number.');
	if (weight != null && !(Number.isFinite(weight) && weight >= 0)) {
		throw new RangeError('Load cannot be negative.');
	}
	return { reps, weight: weight ?? null, weightUnit: weightUnit ?? 'kg' };
}

export interface SetComparison {
	direction: 'up' | 'same' | 'down';
	label: string;
}

export type PersonalBestKind = 'load' | 'reps' | 'estimated_max';

export const KG_PER_LB = 0.45359237;
// Converting between kg and lb rarely lands on an exact plate, so 185 lb and 83.9 kg count as equal.
const MIXED_UNIT_TOLERANCE_KG = 0.1;

export function toKg(weight: number, unit: WeightUnit) {
	return unit === 'lb' ? weight * KG_PER_LB : weight;
}

export function fromKg(kilograms: number, unit: WeightUnit) {
	return unit === 'lb' ? kilograms / KG_PER_LB : kilograms;
}

function round(value: number, decimals: number) {
	const factor = 10 ** decimals;
	return Math.round(value * factor) / factor;
}

/** The load change from `before` to `now`, in the unit of `now`. Zero when the loads are equal. */
function loadDifference(now: SetPerformance, before: SetPerformance) {
	const nowWeight = now.weight ?? 0;
	const beforeWeight = before.weight ?? 0;
	if (now.weightUnit === before.weightUnit) return round(nowWeight - beforeWeight, 2);

	const kilograms = toKg(nowWeight, now.weightUnit) - toKg(beforeWeight, before.weightUnit);
	if (Math.abs(kilograms) < MIXED_UNIT_TOLERANCE_KG) return 0;
	return round(fromKg(kilograms, now.weightUnit), 1);
}

/** Estimated one-rep max in kg, using the Epley formula. */
export function estimatedMaxKg({ reps, weight, weightUnit }: SetPerformance) {
	if (reps === 0 || weight === null) return 0;
	const kilograms = toKg(weight, weightUnit);
	return reps === 1 ? kilograms : kilograms * (1 + reps / 30);
}

function countReps(count: number) {
	return `${count} ${count === 1 ? 'rep' : 'reps'}`;
}

/** Compares load first, then reps at the same load, then estimated one-rep max. */
export function compareSetPerformance(now: SetPerformance, before: SetPerformance): SetComparison {
	if (now.reps === 0) {
		return before.reps === 0
			? { direction: 'same', label: 'Same as last time' }
			: { direction: 'down', label: 'No reps this time' };
	}
	const reps = now.reps - before.reps;
	if (before.reps === 0) return { direction: 'up', label: `Up ${countReps(reps)}` };

	const load = loadDifference(now, before);
	if (load > 0) return { direction: 'up', label: `Up ${load} ${now.weightUnit}` };
	if (load === 0) {
		if (reps > 0) return { direction: 'up', label: `Up ${countReps(reps)}` };
		if (reps < 0) return { direction: 'down', label: `Down ${countReps(-reps)}` };
		return { direction: 'same', label: 'Same as last time' };
	}

	const estimatedMax = round(
		fromKg(estimatedMaxKg(now) - estimatedMaxKg(before), now.weightUnit),
		1
	);
	if (estimatedMax > 0) {
		return { direction: 'up', label: `Est. max up ${estimatedMax} ${now.weightUnit}` };
	}
	return { direction: 'down', label: `Down ${-load} ${now.weightUnit}` };
}

/** Names the best that `now` improves on, or null when it beats nothing or there is no history. */
export function personalBestKind(
	now: SetPerformance,
	history: SetPerformance[]
): PersonalBestKind | null {
	const earlier = history.filter(({ reps }) => reps > 0);
	if (now.reps === 0 || earlier.length === 0) return null;

	const loads = earlier.map((before) => ({
		reps: before.reps,
		difference: loadDifference(now, before)
	}));
	if (loads.every(({ difference }) => difference > 0)) return 'load';

	const sameOrHeavier = loads.filter(({ difference }) => difference <= 0);
	if (
		sameOrHeavier.some(({ difference }) => difference === 0) &&
		sameOrHeavier.every(({ reps }) => now.reps > reps)
	) {
		return 'reps';
	}

	const improvement = estimatedMaxKg(now) - Math.max(...earlier.map(estimatedMaxKg));
	return round(improvement, 1) > 0 ? 'estimated_max' : null;
}

export function formatSetPerformance({ reps, weight, weightUnit }: SetPerformance) {
	return weight === null ? `${reps} × Bodyweight` : `${reps} × ${weight} ${weightUnit}`;
}

/** The load of `set` expressed in `unit`, or null when no conversion is needed. */
export function formatConvertedLoad(set: SetPerformance, unit: WeightUnit) {
	if (set.weight === null || set.weightUnit === unit) return null;
	return `about ${round(fromKg(toKg(set.weight, set.weightUnit), unit), 1)} ${unit}`;
}
