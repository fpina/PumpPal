-- Contract. Migration 0015 has copied and checked everything these tables held.
ALTER TABLE "training_segment" DROP CONSTRAINT "training_segment_workout_id_workout_id_fk";--> statement-breakpoint
DROP INDEX "training_segment_one_open_per_workout_unique";--> statement-breakpoint
ALTER TABLE "training_segment" ALTER COLUMN "training_session_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "training_segment" DROP COLUMN "workout_id";--> statement-breakpoint
DROP TABLE "set";--> statement-breakpoint
DROP TABLE "workout_exercise";--> statement-breakpoint
DROP TABLE "workout";--> statement-breakpoint
DROP FUNCTION "validate_set_target_number"();--> statement-breakpoint
DROP FUNCTION "validate_workout_exercise_order"();
