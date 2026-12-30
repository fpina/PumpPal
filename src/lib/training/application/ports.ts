import type { AthleteId } from '../domain/athlete-id';
import type { CustomExercise } from '../domain/exercise-catalog';
import type { TrainingSession } from '../domain/training-session';
import type {
	PrescriptionDetails,
	TrainingFacts,
	WorkoutPrescription
} from '../domain/workout-prescription';

export type Clock = () => Date;

/** Any part of a Workout Prescription is enough to find the whole. */
export type PrescriptionLocator =
	| { prescriptionId: number }
	| { prescriptionExerciseId: number }
	| { setTargetId: number };

export interface StoredPrescription {
	id: number;
	prescription: WorkoutPrescription;
	facts: TrainingFacts;
}

/** Identifies one creation, so that a retry finds what an earlier attempt stored. */
export interface CreationRequest {
	token: string;
	/** Null when it was not repeated from another Workout Prescription. */
	repeatedFromId: number | null;
}

export interface CreatedPrescription extends PrescriptionDetails {
	id: number;
	repeatedFromId: number | null;
}

export interface WorkoutPrescriptionStore {
	/** Returns null when nothing matches or another Athlete owns it. Locked until the work ends. */
	lock(athleteId: AthleteId, locator: PrescriptionLocator): Promise<StoredPrescription | null>;
	/** Returns null when the token of the request has already been used. */
	add(
		athleteId: AthleteId,
		prescription: WorkoutPrescription,
		request?: CreationRequest
	): Promise<number | null>;
	findCreated(athleteId: AthleteId, token: string): Promise<CreatedPrescription | null>;
	/** Returns the prescription with ids for everything that was new. */
	save(stored: StoredPrescription, next: WorkoutPrescription): Promise<WorkoutPrescription>;
	remove(stored: StoredPrescription): Promise<void>;
}

export interface TrainingSessionStore {
	/** A prescription that was never started yields a planned session. Locked until the work ends. */
	lock(athleteId: AthleteId, prescriptionId: number): Promise<TrainingSession | null>;
	save(prescriptionId: number, previous: TrainingSession, next: TrainingSession): Promise<void>;
}

export interface ExerciseCatalogStore {
	find(exerciseId: number): Promise<{ ownerId: string | null } | null>;
	/** Returns null when the Athlete already has a Custom Exercise with that name. */
	addCustom(athleteId: AthleteId, exercise: CustomExercise): Promise<number | null>;
}

export interface TrainingStores {
	prescriptions: WorkoutPrescriptionStore;
	sessions: TrainingSessionStore;
	catalog: ExerciseCatalogStore;
}

/** Runs work as one unit: everything it saves is stored together, or not at all when it throws. */
export type TrainingUnitOfWork = <T>(work: (stores: TrainingStores) => Promise<T>) => Promise<T>;
