import type { Database, Transaction } from './database';

/** Everything in one Workout Prescription and its Training Session, in order. */
export const trainingGraph = {
	exercises: {
		orderBy: (entry, { asc }) => [asc(entry.position)],
		with: {
			exercise: true,
			targets: { orderBy: (target, { asc }) => [asc(target.setNumber)] }
		}
	},
	session: {
		with: {
			segments: { orderBy: (segment, { asc }) => [asc(segment.startedAt), asc(segment.id)] },
			progress: { with: { result: true } }
		}
	}
} satisfies NonNullable<
	Parameters<Database['query']['workoutPrescription']['findFirst']>[0]
>['with'];

export async function readTrainingGraph(database: Database | Transaction, prescriptionId: number) {
	const row = await database.query.workoutPrescription.findFirst({
		where: (prescription, { eq }) => eq(prescription.id, prescriptionId),
		with: trainingGraph
	});
	return row ?? null;
}
