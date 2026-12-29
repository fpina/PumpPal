/** `1:01:15`, or `01:15` under an hour. */
export function formatDuration(totalSeconds: number) {
	const seconds = Math.max(0, Math.floor(totalSeconds));
	const pad = (value: number) => String(value).padStart(2, '0');
	const hours = Math.floor(seconds / 3600);
	const minutes = Math.floor((seconds % 3600) / 60);
	return hours > 0
		? `${hours}:${pad(minutes)}:${pad(seconds % 60)}`
		: `${pad(minutes)}:${pad(seconds % 60)}`;
}
