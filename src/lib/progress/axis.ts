/** Round ticks that enclose the values. `includeZero` is for marks whose length is the value. */
export function axisTicks(values: number[], { includeZero }: { includeZero: boolean }) {
	const high = Math.max(...values, 0);
	const low = includeZero ? 0 : Math.min(...values);
	// A flat line sits in the middle instead of on the edge.
	const spread = high - low || Math.max(high * 0.1, 1);
	const magnitude = 10 ** Math.floor(Math.log10(spread / 3));
	const step = [1, 2, 2.5, 5, 10]
		.map((factor) => factor * magnitude)
		.find((candidate) => spread / candidate <= 3.5)!;

	const first = Math.floor(low / step);
	const last = Math.max(Math.ceil(high / step), first + 1);
	const decimals = Math.max(0, 1 - Math.floor(Math.log10(step)));
	return Array.from({ length: last - first + 1 }, (_, index) =>
		Number(((first + index) * step).toFixed(decimals))
	);
}
