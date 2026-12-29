import type { TrainingUnitOfWork } from '../../application/ports';
import type { Database } from './database';
import { exerciseCatalogStore } from './exercise-catalog-store';
import { trainingSessionStore } from './training-session-store';
import { workoutPrescriptionStore } from './workout-prescription-store';

/** One PostgreSQL transaction per unit of work. */
export function postgresUnitOfWork(database: Database): TrainingUnitOfWork {
	return (work) =>
		database.transaction((tx) =>
			work({
				prescriptions: workoutPrescriptionStore(tx),
				sessions: trainingSessionStore(tx),
				catalog: exerciseCatalogStore(tx)
			})
		);
}
