/** Tells the server which calendar day it is for the Athlete. */
export const TIME_ZONE_COOKIE = 'pumppal-time-zone';

function dateParts(date: Date, timeZone: string) {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).formatToParts(date);
	const part = (type: Intl.DateTimeFormatPartTypes) =>
		parts.find((entry) => entry.type === type)?.value;
	return { year: part('year'), month: part('month'), day: part('day') };
}

export function workoutDateFromInstant(instant: Date, timeZone: string) {
	const { year, month, day } = dateParts(instant, timeZone);
	if (!year || !month || !day) throw new Error('Could not derive Workout Date.');
	return `${year}-${month}-${day}`;
}

/** Runs in the browser, the only place that knows the Athlete's time zone. */
export function rememberTimeZone() {
	const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
	document.cookie = `${TIME_ZONE_COOKIE}=${encodeURIComponent(timeZone)}; path=/; max-age=31536000; samesite=lax`;
}

export function currentWorkoutDate() {
	return workoutDateFromInstant(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone);
}

export function formatWorkoutDate(
	workoutDate: string,
	locale?: string | string[],
	monthStyle: 'short' | 'long' = 'short'
) {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(workoutDate);
	if (!match) throw new Error('Invalid Workout Date.');
	const [, year, month, day] = match;
	const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
	return new Intl.DateTimeFormat(locale, {
		timeZone: 'UTC',
		year: 'numeric',
		month: monthStyle,
		day: 'numeric'
	}).format(date);
}

/** The name of a workout, or one made from its Workout Date while it has none. */
export function workoutTitle({ name, date }: { name: string | null; date: string }) {
	if (name?.trim()) return name.trim();
	const weekday = new Intl.DateTimeFormat('en', { timeZone: 'UTC', weekday: 'long' });
	return `${weekday.format(new Date(`${date}T00:00:00Z`))} workout`;
}
