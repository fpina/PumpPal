CREATE TABLE "prescription_exercise" (
	"id" serial PRIMARY KEY NOT NULL,
	"prescription_id" integer NOT NULL,
	"exercise_id" integer NOT NULL,
	"position" integer NOT NULL,
	"notes" text,
	CONSTRAINT "prescription_exercise_position_positive_check" CHECK ("prescription_exercise"."position" > 0)
);
--> statement-breakpoint
CREATE TABLE "set_progress" (
	"id" serial PRIMARY KEY NOT NULL,
	"training_session_id" integer NOT NULL,
	"set_target_id" integer NOT NULL,
	"state" varchar(20) NOT NULL,
	CONSTRAINT "set_progress_state_check" CHECK ("set_progress"."state" in ('active', 'completed', 'skipped'))
);
--> statement-breakpoint
CREATE TABLE "set_result" (
	"set_progress_id" integer PRIMARY KEY NOT NULL,
	"reps" integer NOT NULL,
	"weight" numeric(8, 2),
	"weight_unit" varchar(2) NOT NULL,
	"completed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "set_result_reps_nonnegative_check" CHECK ("set_result"."reps" >= 0),
	CONSTRAINT "set_result_weight_nonnegative_check" CHECK ("set_result"."weight" >= 0),
	CONSTRAINT "set_result_weight_unit_check" CHECK ("set_result"."weight_unit" in ('kg', 'lb'))
);
--> statement-breakpoint
CREATE TABLE "set_target" (
	"id" serial PRIMARY KEY NOT NULL,
	"prescription_exercise_id" integer NOT NULL,
	"set_number" integer NOT NULL,
	"reps" integer NOT NULL,
	"weight" numeric(8, 2),
	"weight_unit" varchar(2) DEFAULT 'kg' NOT NULL,
	"rest_seconds" integer,
	CONSTRAINT "set_target_set_number_positive_check" CHECK ("set_target"."set_number" > 0),
	CONSTRAINT "set_target_reps_nonnegative_check" CHECK ("set_target"."reps" >= 0),
	CONSTRAINT "set_target_weight_nonnegative_check" CHECK ("set_target"."weight" >= 0),
	CONSTRAINT "set_target_weight_unit_check" CHECK ("set_target"."weight_unit" in ('kg', 'lb')),
	CONSTRAINT "set_target_rest_nonnegative_check" CHECK ("set_target"."rest_seconds" >= 0)
);
--> statement-breakpoint
CREATE TABLE "training_session" (
	"id" serial PRIMARY KEY NOT NULL,
	"prescription_id" integer NOT NULL,
	"lifecycle" varchar(20) NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone,
	"rest_ends_at" timestamp with time zone,
	CONSTRAINT "training_session_lifecycle_check" CHECK ("training_session"."lifecycle" in ('active', 'finished')),
	CONSTRAINT "training_session_finished_check" CHECK ("training_session"."lifecycle" = 'active' or ("training_session"."finished_at" is not null and "training_session"."rest_ends_at" is null))
);
--> statement-breakpoint
CREATE TABLE "workout_prescription" (
	"id" serial PRIMARY KEY NOT NULL,
	"athlete_id" text NOT NULL,
	"name" varchar(255),
	"date" date NOT NULL,
	"notes" text,
	"repeat_token" text,
	"repeated_from_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "training_segment" ADD COLUMN "training_session_id" integer;--> statement-breakpoint
ALTER TABLE "prescription_exercise" ADD CONSTRAINT "prescription_exercise_prescription_id_workout_prescription_id_fk" FOREIGN KEY ("prescription_id") REFERENCES "public"."workout_prescription"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "set_progress" ADD CONSTRAINT "set_progress_training_session_id_training_session_id_fk" FOREIGN KEY ("training_session_id") REFERENCES "public"."training_session"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "set_progress" ADD CONSTRAINT "set_progress_set_target_id_set_target_id_fk" FOREIGN KEY ("set_target_id") REFERENCES "public"."set_target"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "set_result" ADD CONSTRAINT "set_result_set_progress_id_set_progress_id_fk" FOREIGN KEY ("set_progress_id") REFERENCES "public"."set_progress"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "set_target" ADD CONSTRAINT "set_target_prescription_exercise_id_prescription_exercise_id_fk" FOREIGN KEY ("prescription_exercise_id") REFERENCES "public"."prescription_exercise"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training_session" ADD CONSTRAINT "training_session_prescription_id_workout_prescription_id_fk" FOREIGN KEY ("prescription_id") REFERENCES "public"."workout_prescription"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_prescription" ADD CONSTRAINT "workout_prescription_athlete_id_user_id_fk" FOREIGN KEY ("athlete_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workout_prescription" ADD CONSTRAINT "workout_prescription_repeated_from_id_workout_prescription_id_fk" FOREIGN KEY ("repeated_from_id") REFERENCES "public"."workout_prescription"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "prescription_exercise_exercise_idx" ON "prescription_exercise" USING btree ("exercise_id");--> statement-breakpoint
CREATE UNIQUE INDEX "set_progress_session_target_unique" ON "set_progress" USING btree ("training_session_id","set_target_id");--> statement-breakpoint
CREATE UNIQUE INDEX "set_progress_one_active_per_session_unique" ON "set_progress" USING btree ("training_session_id") WHERE "set_progress"."state" = 'active';--> statement-breakpoint
CREATE INDEX "set_progress_set_target_idx" ON "set_progress" USING btree ("set_target_id");--> statement-breakpoint
CREATE UNIQUE INDEX "training_session_prescription_unique" ON "training_session" USING btree ("prescription_id");--> statement-breakpoint
CREATE UNIQUE INDEX "workout_prescription_repeat_token_unique" ON "workout_prescription" USING btree ("repeat_token");--> statement-breakpoint
CREATE INDEX "workout_prescription_athlete_date_idx" ON "workout_prescription" USING btree ("athlete_id","date" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "training_segment" ADD CONSTRAINT "training_segment_training_session_id_training_session_id_fk" FOREIGN KEY ("training_session_id") REFERENCES "public"."training_session"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "training_segment_one_open_per_session_unique" ON "training_segment" USING btree ("training_session_id") WHERE "training_segment"."finished_at" is null;--> statement-breakpoint
CREATE INDEX "training_segment_session_idx" ON "training_segment" USING btree ("training_session_id");--> statement-breakpoint
-- Backfill. Prescription, Prescription Exercise and Set Target ids are preserved, so links stay valid.
INSERT INTO "workout_prescription" ("id", "athlete_id", "name", "date", "notes", "repeat_token", "repeated_from_id", "created_at")
SELECT "id", "user_id", "name", "date", "notes", "repeat_token", "repeated_from_workout_id", "created_at" AT TIME ZONE 'UTC'
FROM "workout";--> statement-breakpoint
INSERT INTO "prescription_exercise" ("id", "prescription_id", "exercise_id", "position", "notes")
SELECT "id", "workout_id", "exercise_id", "order", "notes" FROM "workout_exercise";--> statement-breakpoint
INSERT INTO "set_target" ("id", "prescription_exercise_id", "set_number", "reps", "weight", "weight_unit", "rest_seconds")
SELECT "id", "workout_exercise_id", "set_number", "reps", "weight", "weight_unit", "rest_time_seconds" FROM "set";--> statement-breakpoint
-- A workout that was never started but holds Set Results predates live training. Its results are kept
-- by treating it as finished, as migration 0002 did.
INSERT INTO "training_session" ("prescription_id", "lifecycle", "started_at", "finished_at", "rest_ends_at")
SELECT
	"workout"."id",
	CASE WHEN "workout"."session_status" = 'active' THEN 'active' ELSE 'finished' END,
	coalesce("workout"."started_at", "workout"."active_started_at", "results"."first_at", "workout"."finished_at", "workout"."created_at" AT TIME ZONE 'UTC'),
	CASE
		WHEN "workout"."session_status" = 'active' THEN "workout"."finished_at"
		ELSE coalesce("workout"."finished_at", "results"."last_at", "workout"."started_at", "workout"."created_at" AT TIME ZONE 'UTC')
	END,
	CASE WHEN "workout"."session_status" = 'active' THEN "workout"."rest_ends_at" END
FROM "workout"
LEFT JOIN (
	SELECT
		"workout_exercise"."workout_id",
		min(coalesce("set"."completed_at", "set"."created_at" AT TIME ZONE 'UTC')) AS "first_at",
		max(coalesce("set"."completed_at", "set"."created_at" AT TIME ZONE 'UTC')) AS "last_at"
	FROM "set"
	INNER JOIN "workout_exercise" ON "workout_exercise"."id" = "set"."workout_exercise_id"
	WHERE "set"."status" = 'completed'
	GROUP BY "workout_exercise"."workout_id"
) AS "results" ON "results"."workout_id" = "workout"."id"
WHERE "workout"."session_status" <> 'planned' OR "results"."workout_id" IS NOT NULL;--> statement-breakpoint
UPDATE "training_segment"
SET "training_session_id" = "training_session"."id"
FROM "training_session"
WHERE "training_session"."prescription_id" = "training_segment"."workout_id";--> statement-breakpoint
INSERT INTO "set_progress" ("training_session_id", "set_target_id", "state")
SELECT "training_session"."id", "set"."id", "set"."status"
FROM "set"
INNER JOIN "workout_exercise" ON "workout_exercise"."id" = "set"."workout_exercise_id"
INNER JOIN "training_session" ON "training_session"."prescription_id" = "workout_exercise"."workout_id"
WHERE "set"."status" IN ('completed', 'skipped')
	OR ("set"."status" = 'active' AND "training_session"."lifecycle" = 'active');--> statement-breakpoint
INSERT INTO "set_result" ("set_progress_id", "reps", "weight", "weight_unit", "completed_at")
SELECT
	"set_progress"."id",
	"set"."actual_reps",
	"set"."actual_weight",
	coalesce("set"."actual_weight_unit", "set"."weight_unit"),
	coalesce("set"."completed_at", "set"."created_at" AT TIME ZONE 'UTC')
FROM "set_progress"
INNER JOIN "set" ON "set"."id" = "set_progress"."set_target_id"
WHERE "set_progress"."state" = 'completed';--> statement-breakpoint
-- Every migration in a run shares one transaction, so any failure here leaves the old schema untouched.
DO $$
BEGIN
	IF (SELECT count(*) FROM "workout") <> (SELECT count(*) FROM "workout_prescription")
		OR (SELECT count(*) FROM "workout_exercise") <> (SELECT count(*) FROM "prescription_exercise")
		OR (SELECT count(*) FROM "set") <> (SELECT count(*) FROM "set_target") THEN
		RAISE EXCEPTION 'Backfill lost part of a Workout Prescription.';
	END IF;
	IF EXISTS (
		SELECT 1 FROM "workout"
		INNER JOIN "workout_prescription" USING ("id")
		WHERE "workout"."user_id" <> "workout_prescription"."athlete_id"
	) THEN
		RAISE EXCEPTION 'Backfill changed who owns a Workout Prescription.';
	END IF;
	IF (SELECT count(*) FROM "set" WHERE "status" = 'completed') <> (SELECT count(*) FROM "set_result") THEN
		RAISE EXCEPTION 'Backfill lost a Set Result.';
	END IF;
	IF EXISTS (SELECT 1 FROM "training_segment" WHERE "training_session_id" IS NULL) THEN
		RAISE EXCEPTION 'A Training Segment belongs to a workout that was never started.';
	END IF;
	IF EXISTS (
		SELECT 1
		FROM "training_session"
		LEFT JOIN "training_segment"
			ON "training_segment"."training_session_id" = "training_session"."id"
			AND "training_segment"."finished_at" IS NULL
		WHERE ("training_session"."lifecycle" = 'active') <> ("training_segment"."id" IS NOT NULL)
	) THEN
		RAISE EXCEPTION 'An active Training Session must have exactly one open Training Segment, and a finished one none.';
	END IF;
	IF EXISTS (
		SELECT 1
		FROM "workout"
		INNER JOIN "training_session" ON "training_session"."prescription_id" = "workout"."id"
		LEFT JOIN "training_segment" ON "training_segment"."training_session_id" = "training_session"."id"
		GROUP BY "workout"."id"
		HAVING coalesce("workout"."duration_seconds", 0) <> coalesce(sum("training_segment"."duration_seconds"), 0)
	) THEN
		RAISE EXCEPTION 'An Elapsed Duration does not match its Training Segments.';
	END IF;
END;
$$;--> statement-breakpoint
SELECT
	setval(pg_get_serial_sequence('workout_prescription', 'id'), coalesce((SELECT max("id") FROM "workout_prescription"), 0) + 1, false),
	setval(pg_get_serial_sequence('prescription_exercise', 'id'), coalesce((SELECT max("id") FROM "prescription_exercise"), 0) + 1, false),
	setval(pg_get_serial_sequence('set_target', 'id'), coalesce((SELECT max("id") FROM "set_target"), 0) + 1, false);--> statement-breakpoint
-- Deferred rules come last: rows written before a deferred trigger exists cannot block the DDL above.
ALTER TABLE "prescription_exercise" ADD CONSTRAINT "prescription_exercise_exercise_id_exercise_id_fk" FOREIGN KEY ("exercise_id") REFERENCES "public"."exercise"("id") ON DELETE no action ON UPDATE no action DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint
ALTER TABLE "prescription_exercise" ADD CONSTRAINT "prescription_exercise_position_unique" UNIQUE("prescription_id","position") DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint
ALTER TABLE "set_target" ADD CONSTRAINT "set_target_set_number_unique" UNIQUE("prescription_exercise_id","set_number") DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint
CREATE FUNCTION "validate_prescription_exercise_position"() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
	IF EXISTS (
		SELECT 1 FROM "prescription_exercise"
		WHERE "prescription_id" IN (OLD."prescription_id", NEW."prescription_id")
		GROUP BY "prescription_id"
		HAVING min("position") <> 1 OR max("position") <> count(*)
	) THEN
		RAISE EXCEPTION 'Prescription Exercise positions must be contiguous.'
			USING ERRCODE = '23514', CONSTRAINT = 'prescription_exercise_position_contiguous';
	END IF;
	RETURN NULL;
END;
$$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "prescription_exercise_position_contiguous"
AFTER INSERT OR UPDATE OR DELETE ON "prescription_exercise"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION "validate_prescription_exercise_position"();--> statement-breakpoint
CREATE FUNCTION "validate_set_target_set_number"() RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
	IF EXISTS (
		SELECT 1 FROM "set_target"
		WHERE "prescription_exercise_id" IN (OLD."prescription_exercise_id", NEW."prescription_exercise_id")
		GROUP BY "prescription_exercise_id"
		HAVING min("set_number") <> 1 OR max("set_number") <> count(*)
	) THEN
		RAISE EXCEPTION 'Set Target numbers must be contiguous.'
			USING ERRCODE = '23514', CONSTRAINT = 'set_target_set_number_contiguous';
	END IF;
	RETURN NULL;
END;
$$;--> statement-breakpoint
CREATE CONSTRAINT TRIGGER "set_target_set_number_contiguous"
AFTER INSERT OR UPDATE OR DELETE ON "set_target"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION "validate_set_target_set_number"();
