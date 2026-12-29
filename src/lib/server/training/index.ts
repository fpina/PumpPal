import { db } from '$lib/server/db';
import { createTrainingSessionCommands } from '$lib/training/application/training-session-commands';
import { createWorkoutBuilder } from '$lib/training/application/workout-builder';
import { previousPerformanceQueries } from '$lib/training/infrastructure/postgres/previous-performance';
import { trainingQueries as createTrainingQueries } from '$lib/training/infrastructure/postgres/training-queries';
import { postgresUnitOfWork } from '$lib/training/infrastructure/postgres/unit-of-work';

const unitOfWork = postgresUnitOfWork(db);

export const workoutBuilder = createWorkoutBuilder(unitOfWork);
export const trainingSessions = createTrainingSessionCommands(unitOfWork, () => new Date());
export const trainingQueries = createTrainingQueries(db);
export const previousPerformance = previousPerformanceQueries(db);
