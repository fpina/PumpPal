import { formatWorkoutDate } from '$lib/workout-date';

export const formatDay = (date: string) => formatWorkoutDate(date);

export function formatNumber(
	value: number,
	decimals = value !== 0 && Math.abs(value) < 10 ? 1 : 0
) {
	return new Intl.NumberFormat(undefined, { maximumFractionDigits: decimals }).format(value);
}
