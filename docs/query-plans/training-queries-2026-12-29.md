# Training query plans after the schema split

Recorded on 2026-12-29 on PostgreSQL 16, after migrations 0015 and 0016 replaced the combined tables. These plans supersede the [ordering plans of 2026-07-14](workout-ordering-2026-07-14.md).

The database held 20 Athletes with 1,000 finished workouts each, about eight years of training three times a week. Every workout had 5 exercises of 4 sets, which makes 400,000 Set Results in total and 20,000 per Athlete. Times are for one Athlete with warm caches, including the time Drizzle takes to build and map the queries.

| Read                                             | Queries |  Time | How                                                                                                              |
| ------------------------------------------------ | ------: | ----: | ---------------------------------------------------------------------------------------------------------------- |
| One workout with its session (`trainingQueries`) |       1 |  4 ms | Index scans on every large table, in the order the page shows                                                    |
| Target Suggestions for its 5 exercises           |       1 |  4 ms | `workout_prescription_athlete_date_idx` limits the read to 43 workouts; every later step is an index scan        |
| Previous Performance for its 5 exercises         |       2 | 76 ms | Reads the Athlete's whole history of those exercises; PostgreSQL scans `set_target` because it needs 1 row in 20 |
| The progress page's history                      |       2 | 96 ms | Returns all 20,000 Set Results; scanning is the right plan when an Athlete owns 5% of the table                  |

The sequential scans are a choice of the planner at this size, not a missing index: every join column they touch has one. [ADR 0008](../adr/0008-derive-progress-from-set-results.md) says when to revisit this.
