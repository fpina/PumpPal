import { db } from '$lib/server/db';
import { createTrainingSessionCommands } from '$lib/training/application/training-session-commands';
import { createWorkoutBuilder } from '$lib/training/application/workout-builder';
import { previousPerformanceQueries } from '$lib/training/infrastructure/postgres/previous-performance';
import { targetSuggestionQueries } from '$lib/training/infrastructure/postgres/target-suggestions';
import { trainingHistoryQueries } from '$lib/training/infrastructure/postgres/training-history';
import { trainingQueries as createTrainingQueries } from '$lib/training/infrastructure/postgres/training-queries';
import { defaultProgressionPolicy } from '$lib/training/domain/target-suggestion';
import { postgresUnitOfWork } from '$lib/training/infrastructure/postgres/unit-of-work';

const unitOfWork = postgresUnitOfWork(db);

export const workoutBuilder = createWorkoutBuilder(unitOfWork);
export const trainingSessions = createTrainingSessionCommands(unitOfWork, () => new Date());
export const trainingQueries = createTrainingQueries(db);
export const previousPerformance = previousPerformanceQueries(db);
export const trainingHistory = trainingHistoryQueries(db);
export const targetSuggestions = targetSuggestionQueries(db, defaultProgressionPolicy);
