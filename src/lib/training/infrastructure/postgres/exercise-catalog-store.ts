import { exercise } from '$lib/server/db/schema';
import { eq } from 'drizzle-orm';
import type { ExerciseCatalogStore } from '../../application/ports';
import type { Transaction } from './database';

export function exerciseCatalogStore(tx: Transaction): ExerciseCatalogStore {
	return {
		async find(exerciseId) {
			const [found] = await tx
				.select({ ownerId: exercise.ownerId })
				.from(exercise)
				.where(eq(exercise.id, exerciseId));
			return found ?? null;
		},

		async addCustom(athleteId, custom) {
			const [created] = await tx
				.insert(exercise)
				.values({ ownerId: athleteId, ...custom })
				.onConflictDoNothing()
				.returning({ id: exercise.id });
			return created?.id ?? null;
		}
	};
}
