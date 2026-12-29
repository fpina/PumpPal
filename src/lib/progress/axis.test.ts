import { expect, it } from 'vitest';
import { axisTicks } from './axis';

it.each([
	['nothing yet', [0], true, [0, 0.5]],
	['a volume', [0, 1240, 6800], true, [0, 2000, 4000, 6000, 8000]],
	['a narrow strength range', [101.2, 108], false, [100, 102, 104, 106, 108]],
	['a single value', [100], false, [100, 105]]
])('gives round ticks for %s', (_, values, includeZero, expected) => {
	expect(axisTicks(values, { includeZero })).toEqual(expected);
});

it('always encloses the values', () => {
	for (let value = 0.3; value < 1e6; value *= 1.37) {
		const ticks = axisTicks([value, value * 1.9], { includeZero: false });
		expect(ticks[0]).toBeLessThanOrEqual(value);
		expect(ticks.at(-1)).toBeGreaterThanOrEqual(value * 1.9);
		expect(ticks.length).toBeLessThanOrEqual(6);
	}
});
