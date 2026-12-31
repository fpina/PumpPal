# Operations

## Schema delivery

`drizzle/` is PumpPal's authoritative schema history. Change the Drizzle schema, generate and commit a versioned migration, then apply it with `npm run db:migrate`. The same command is used locally, in CI, and before deployment; schema push is not part of this workflow.

A local database created by the retired schema-push workflow must be recreated before adopting migrations because it has no migration ledger. Do not try to mix unmanaged schema state with the versioned history.

The common Catalog Exercises that every Athlete sees are delivered the same way (migration 0017). The app lists the ones an Athlete has not used by id, so insert new ones from popular to rare. A migration never renames or replaces an exercise that is already in the shared catalog.

### Splitting prescriptions and sessions (migrations 0015 and 0016)

These migrations copy every workout into separate prescription and session tables, check the copy, and then drop the `workout`, `workout_exercise`, and `set` tables. The old application cannot run on the new schema.

1. Stop the application, so no workout changes during the copy.
2. Back up the database: `pg_dump --format=custom --file=before-0015.dump "$DATABASE_URL"`.
3. Run `npm run db:migrate`. All pending migrations share one transaction. If the copied counts, ownership, or durations do not match, it stops and leaves the old schema untouched.
4. Deploy and start the new application.

There is no down migration. To go back, restore the backup into an empty database with `pg_restore --no-owner --dbname="$EMPTY_DATABASE_URL" before-0015.dump`, then start the previous application version against it. Training recorded after the migration is lost.

## Operational failures

Workout Builder and Training Session commands return typed domain rejections that route adapters preserve as 4xx outcomes. Known Better Auth credential and email-conflict responses do the same. Unexpected database, PostgreSQL SQLSTATE, `postgres` connection, Node socket, and invariant failures remain operational errors: adapters write a structured error event with the operation name and return a generic internal failure to the Athlete.

## Local database

`docker compose up` starts PostgreSQL 16.4 on port 5433. Test harnesses derive and remove `_test_` databases; they never reset the configured development database.
