// Workout Dates are calendar days written `YYYY-MM-DD`, so they compare correctly as text.
const DAY = 86_400_000;

function toDays(date: string) {
	return Date.parse(`${date}T00:00:00Z`) / DAY;
}

export function addDays(date: string, days: number) {
	return new Date((toDays(date) + days) * DAY).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string) {
	return toDays(to) - toDays(from);
}

/** The Monday on or before a Workout Date. */
export function startOfWeek(date: string) {
	const weekday = new Date(toDays(date) * DAY).getUTCDay();
	return addDays(date, -((weekday + 6) % 7));
}
