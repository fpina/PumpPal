import type { Text } from '$lib/i18n';
import { portuguese } from '$lib/i18n/portuguese';
import type { z } from 'zod';

/** What is wrong with each field, in texts that the interface can say in every language. */
export function fieldErrors<T>(error: z.ZodError<T>) {
	const { fieldErrors } = error.flatten();
	return Object.fromEntries(
		Object.entries<string[] | undefined>(fieldErrors).map(([field, messages]) => [
			field,
			messages?.map((text) => (Object.hasOwn(portuguese, text) ? text : 'Check this field.'))
		])
	) as Partial<Record<keyof T, Text[]>>;
}
