import { TIME_ZONE_COOKIE, workoutDateFromInstant } from '$lib/workout-date';
import type { Cookies } from '@sveltejs/kit';

/** The Athlete's own calendar day. UTC until the browser has said which time zone it is in. */
export function athleteToday(cookies: Pick<Cookies, 'get'>, now = new Date()) {
	try {
		return workoutDateFromInstant(now, cookies.get(TIME_ZONE_COOKIE) || 'UTC');
	} catch {
		// The cookie is the browser's to write, so it can name a zone that does not exist.
		return workoutDateFromInstant(now, 'UTC');
	}
}
