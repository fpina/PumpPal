import { message } from '$lib/i18n';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatDuration } from './duration';
import { SessionClock } from './session-clock.svelte';

const NOW = Date.parse('2026-07-13T10:00:00Z');
const after = (seconds: number) => new Date(NOW + seconds * 1000);
const activeSession = {
	lifecycle: 'active' as const,
	durationSeconds: 0,
	activeSince: after(0),
	restEndsAt: null as Date | null
};

let dispose: () => void;

function run(initial: Partial<Omit<typeof activeSession, 'lifecycle'>> = {}) {
	const session = $state({ current: { ...activeSession, ...initial } });
	let clock!: SessionClock;
	dispose = $effect.root(() => {
		clock = new SessionClock(() => session.current);
	});
	flushSync();
	return {
		clock,
		update(change: Partial<typeof activeSession>) {
			session.current = { ...session.current, ...change };
			flushSync();
		}
	};
}

function pass(seconds: number) {
	vi.advanceTimersByTime(seconds * 1000);
	flushSync();
}

beforeEach(() => {
	vi.useFakeTimers({ now: NOW });
	navigator.vibrate = vi.fn(() => true);
});
afterEach(() => {
	dispose();
	vi.useRealTimers();
});

describe('Elapsed Duration', () => {
	it('adds the open Training Segment to the closed ones', () => {
		const { clock } = run({ durationSeconds: 90 });
		expect(clock.elapsed).toBe('01:30');
		pass(30);
		expect(clock.elapsed).toBe('02:00');
	});

	it('never counts backwards when the server clock is ahead', () => {
		expect(run({ activeSince: after(5) }).clock.elapsed).toBe('00:00');
	});

	it.each([
		[0, '00:00'],
		[75.9, '01:15'],
		[3675, '1:01:15'],
		[-5, '00:00']
	])('formats %s seconds as %s', (seconds, expected) => {
		expect(formatDuration(seconds)).toBe(expected);
	});
});

describe('rest', () => {
	it('counts down to the stored deadline and announces the end once', () => {
		const { clock } = run({ restEndsAt: after(90) });
		expect([clock.rest, clock.restRemaining]).toEqual(['resting', '01:30']);
		expect(clock.announcement).toEqual(message('Rest for {seconds} seconds.', { seconds: 90 }));

		pass(89);
		expect([clock.rest, clock.restRemaining]).toEqual(['resting', '00:01']);
		expect(clock.announcement).toEqual(message('Rest for {seconds} seconds.', { seconds: 90 }));

		pass(1);
		expect(clock.rest).toBe('over');
		expect(clock.announcement).toBe('Rest complete. Ready for your next set.');
		pass(60);
		expect(navigator.vibrate).toHaveBeenCalledTimes(1);
	});

	it('catches up as soon as a background tab is shown again', () => {
		const { clock } = run({ restEndsAt: after(90) });
		// Moves the clock without running timers, as a suspended tab does.
		vi.setSystemTime(after(120));
		expect(clock.rest).toBe('resting');

		document.dispatchEvent(new Event('visibilitychange'));
		flushSync();
		expect(clock.rest).toBe('over');
		expect(clock.elapsed).toBe('02:00');
		expect(clock.announcement).toContain('Rest complete');
	});

	it('shows, but does not announce, a rest that ended before the page opened', () => {
		const { clock } = run({ restEndsAt: after(-10) });
		pass(5);
		expect(clock.rest).toBe('over');
		expect(clock.announcement).toBe('');
		expect(navigator.vibrate).not.toHaveBeenCalled();
	});

	it('follows a changed or dismissed deadline', () => {
		const { clock, update } = run({ restEndsAt: after(30) });
		update({ restEndsAt: after(60) });
		pass(45);
		expect(clock.restRemaining).toBe('00:15');

		update({ restEndsAt: null });
		pass(60);
		expect(clock.rest).toBe('none');
		expect(clock.announcement).toBe('');
		expect(navigator.vibrate).not.toHaveBeenCalled();
	});
});
