import { randomUUID } from 'node:crypto';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals }) => ({
	user: locals.user,
	language: locals.language,
	locale: locals.locale,
	/** For the next workout. Every page can start one. */
	newWorkoutToken: randomUUID()
});
