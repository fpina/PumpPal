import { randomUUID } from 'node:crypto';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals }) => ({
	user: locals.user,
	/** For the next workout. Every page can start one. */
	newWorkoutToken: randomUUID()
});
