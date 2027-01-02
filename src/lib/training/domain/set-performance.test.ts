import { describe, expect, it } from 'vitest';
import {
	compareSetPerformance,
	convertedLoad,
	isSamePerformance,
	personalBestKind,
	type SetPerformance,
	type WeightUnit
} from './set-performance';

const performed = (
	reps: number,
	weight: number | null,
	weightUnit: WeightUnit = 'kg'
): SetPerformance => ({ reps, weight, weightUnit });

describe('comparing a Set Result with the Previous Performance', () => {
	it.each([
		[
			'heavier load',
			performed(8, 102.5),
			performed(8, 100),
			{ direction: 'up', change: 'load', amount: 2.5, weightUnit: 'kg' }
		],
		[
			'heavier load by a quarter kilo',
			performed(8, 100.25),
			performed(8, 100),
			{ direction: 'up', change: 'load', amount: 0.25, weightUnit: 'kg' }
		],
		[
			'heavier load in lb',
			performed(5, 190, 'lb'),
			performed(5, 185, 'lb'),
			{ direction: 'up', change: 'load', amount: 5, weightUnit: 'lb' }
		],
		[
			'one more rep',
			performed(9, 100),
			performed(8, 100),
			{ direction: 'up', change: 'reps', amount: 1 }
		],
		[
			'more reps',
			performed(10, 100),
			performed(8, 100),
			{ direction: 'up', change: 'reps', amount: 2 }
		],
		['a tie', performed(8, 100), performed(8, 100), { direction: 'same', change: 'none' }],
		[
			'fewer reps',
			performed(7, 100),
			performed(8, 100),
			{ direction: 'down', change: 'reps', amount: 1 }
		],
		[
			'lighter load',
			performed(8, 95),
			performed(8, 100),
			{ direction: 'down', change: 'load', amount: 5, weightUnit: 'kg' }
		],
		[
			'lighter but stronger',
			performed(12, 95),
			performed(8, 100),
			{ direction: 'up', change: 'estimated_max', amount: 6.3, weightUnit: 'kg' }
		],
		[
			'a failed set',
			performed(0, 100),
			performed(8, 100),
			{ direction: 'down', change: 'no_reps' }
		],
		[
			'recovering a failed set',
			performed(3, 95),
			performed(0, 100),
			{ direction: 'up', change: 'reps', amount: 3 }
		],
		[
			'more bodyweight reps',
			performed(12, null),
			performed(10, null),
			{ direction: 'up', change: 'reps', amount: 2 }
		],
		[
			'added load',
			performed(8, 10),
			performed(10, null),
			{ direction: 'up', change: 'load', amount: 10, weightUnit: 'kg' }
		]
	] as const)('reports %s', (_case, now, before, comparison) => {
		expect(compareSetPerformance(now, before)).toEqual(comparison);
	});

	it('normalizes mixed units and answers in the unit used now', () => {
		expect(compareSetPerformance(performed(8, 85), performed(8, 185, 'lb'))).toEqual({
			direction: 'up',
			change: 'load',
			amount: 1.1,
			weightUnit: 'kg'
		});
		expect(compareSetPerformance(performed(8, 185, 'lb'), performed(8, 80))).toEqual({
			direction: 'up',
			change: 'load',
			amount: 8.6,
			weightUnit: 'lb'
		});
		expect(compareSetPerformance(performed(8, 83.9), performed(8, 185, 'lb'))).toEqual({
			direction: 'same',
			change: 'none'
		});
	});
});

describe('recognizing a Personal Best', () => {
	const history = [performed(8, 100), performed(5, 110), performed(12, 80)];

	it.each([
		['the heaviest load', performed(3, 112.5), 'load'],
		['the most reps at a load', performed(9, 100), 'reps'],
		['the best estimated max', performed(9, 105), 'estimated_max'],
		['nothing on a tie', performed(8, 100), null],
		['nothing below history', performed(6, 100), null],
		['nothing without reps', performed(0, 150), null]
	] as const)('reports %s', (_case, now, kind) => {
		expect(personalBestKind(now, history)).toBe(kind);
	});

	it('ignores a rep count already beaten at a heavier load', () => {
		expect(personalBestKind(performed(7, 90), [performed(6, 90), performed(8, 100)])).toBeNull();
	});

	it('claims nothing without an earlier successful set', () => {
		expect(personalBestKind(performed(8, 100), [])).toBeNull();
		expect(personalBestKind(performed(8, 100), [performed(0, 100)])).toBeNull();
	});

	it('normalizes mixed units', () => {
		expect(personalBestKind(performed(8, 85), [performed(8, 185, 'lb')])).toBe('load');
		expect(personalBestKind(performed(8, 83.9), [performed(8, 185, 'lb')])).toBeNull();
	});
});

describe('telling loads apart', () => {
	it('converts a load only when it is in the other unit', () => {
		expect(convertedLoad(performed(8, 185, 'lb'), 'kg')).toBe(83.9);
		expect(convertedLoad(performed(8, 100), 'kg')).toBeNull();
		expect(convertedLoad(performed(8, null, 'lb'), 'kg')).toBeNull();
	});

	it('sees the same reps and load, whatever the unit of bodyweight', () => {
		expect(isSamePerformance(performed(8, 100), performed(8, 100))).toBe(true);
		expect(isSamePerformance(performed(8, 100), performed(7, 100))).toBe(false);
		expect(isSamePerformance(performed(8, 100), performed(8, 100, 'lb'))).toBe(false);
		expect(isSamePerformance(performed(8, null), performed(8, null, 'lb'))).toBe(true);
	});
});
