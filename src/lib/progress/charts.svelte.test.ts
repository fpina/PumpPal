import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import type { SessionPerformance, VolumeBar } from '$lib/training/domain/training-progress';
import EstimatedMaxChart from './EstimatedMaxChart.svelte';
import VolumeChart from './VolumeChart.svelte';

const bars: VolumeBar[] = [
	{ from: '2026-07-06', to: '2026-07-12', kgPerWeek: 1000, inProgress: false },
	{ from: '2026-07-13', to: '2026-07-19', kgPerWeek: 0, inProgress: true }
];

const session = (sessionId: number, date: string, kg: number): SessionPerformance => ({
	sessionId,
	date,
	setCount: 1,
	volumeKg: kg,
	topSet: { reps: 1, weight: kg, weightUnit: 'kg' },
	estimatedMaxKg: kg
});

describe('charts', () => {
	it('reads one value at a time with the keyboard, starting at the latest', async () => {
		render(VolumeChart, { bars, unit: 'lb' });
		const reader = screen.getByRole('slider', { name: 'Weekly volume' });
		expect(reader.getAttribute('aria-valuetext')).toBe(
			'Jul 13, 2026 to Jul 19, 2026, in progress: 0 lb'
		);
		await fireEvent.input(reader, { target: { value: '0' } });
		expect(reader.getAttribute('aria-valuetext')).toBe('Jul 6, 2026 to Jul 12, 2026: 2,205 lb');
	});

	it.each([
		['a single session', [session(1, '2026-07-06', 100)]],
		['sessions on one day', [session(1, '2026-07-06', 100), session(2, '2026-07-06', 100)]]
	])('places %s in the middle', (_, sessions) => {
		const { container } = render(EstimatedMaxChart, { sessions, unit: 'kg' });
		expect(container.querySelector<HTMLElement>('.dot')!.style.left).toBe('50%');
		expect(container.innerHTML).not.toContain('NaN');
	});
});
