import type {
	PersonalBestKind,
	SetComparison,
	SetPerformance,
	WeightUnit
} from '../domain/set-performance';
import type { TargetSuggestion } from '../domain/target-suggestion';
import type { PerformedSet } from '../domain/training-progress';
import type {
	SessionCapabilities,
	SessionLifecycle,
	SetProgressCapabilities,
	SetProgressState,
	SetResult
} from '../domain/training-session';

export interface PrescriptionSummary {
	id: number;
	name: string | null;
	date: string;
	notes: string | null;
	lifecycle: SessionLifecycle;
}

/** A workout the Athlete has done and can do again. */
export interface RepeatableWorkout {
	id: number;
	name: string | null;
	date: string;
	/** The names of its exercises, in order. */
	exercises: string[];
}

export interface CatalogEntry {
	id: number;
	name: string;
	muscleGroup: string | null;
}

/** What a new Set Target starts from. */
export interface SetDefaults {
	weightUnit: WeightUnit;
	restSeconds: number | null;
}

export interface SetView extends SetPerformance {
	id: number;
	setNumber: number;
	restSeconds: number | null;
	state: SetProgressState;
	result: SetResult | null;
	capabilities: SetProgressCapabilities & { canEdit: boolean };
}

export interface ExerciseView {
	/** The Prescription Exercise. */
	id: number;
	position: number;
	notes: string | null;
	exercise: CatalogEntry;
	sets: SetView[];
	capabilities: { canRemove: boolean };
}

/** A Workout Prescription together with the state of its Training Session. */
export interface TrainingView {
	id: number;
	name: string | null;
	date: string;
	notes: string | null;
	lifecycle: SessionLifecycle;
	startedAt: Date | null;
	/** When the open Training Segment began. */
	activeSince: Date | null;
	finishedAt: Date | null;
	/** Elapsed Duration of every closed Training Segment. */
	durationSeconds: number;
	restEndsAt: Date | null;
	/** How many Training Segments the session has. */
	segmentCount: number;
	exercises: ExerciseView[];
	capabilities: SessionCapabilities & {
		canEditPrescription: boolean;
		canDeletePrescription: boolean;
	};
}

/** What a session must say about itself to be compared with earlier ones. */
export interface SessionToCompare {
	/** The Workout Prescription. */
	id: number;
	startedAt: Date | null;
	exercises: (Pick<ExerciseView, 'id'> & {
		exercise: Pick<CatalogEntry, 'id'>;
		sets: Pick<SetView, 'id' | 'setNumber' | 'result'>[];
	})[];
}

export interface SetPreviousPerformance {
	previous: SetPerformance | null;
	comparison: SetComparison | null;
	personalBest: PersonalBestKind | null;
}

export interface PreviousPerformance {
	/** The Workout Date each exercise was last performed, by exercise id. Absent without history. */
	lastPerformed: Record<number, string>;
	/** By Set Target id. */
	sets: Record<number, SetPreviousPerformance>;
}

export interface TrainingHistory {
	/** Every Set Result, oldest first. */
	sets: PerformedSet[];
	/** The exercises that have a Set Result, by name. */
	exercises: CatalogEntry[];
}

/** What a prescription must say about itself to receive suggestions. */
export interface PrescriptionToPlan {
	/** The Workout Date. */
	date: string;
	exercises: { exercise: Pick<CatalogEntry, 'id'> }[];
}

/** By exercise id. */
export type TargetSuggestions = Record<number, TargetSuggestion>;
