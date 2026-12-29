import { expect, it } from 'vitest';
import { athleteToday } from './athlete-clock';

it.each([
	['Pacific/Kiritimati', '2026-07-16'],
	['America/Los_Angeles', '2026-07-15'],
	['Not/AZone', '2026-07-15'],
	[undefined, '2026-07-15']
])('knows the calendar day in %s', (zone, expected) => {
	expect(athleteToday({ get: () => zone }, new Date('2026-07-15T12:00:00Z'))).toBe(expected);
});
