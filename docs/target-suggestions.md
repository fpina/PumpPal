# Target Suggestions

A Target Suggestion is an optional next target for one exercise. Nothing changes until the Athlete accepts it. It appears in two places:

- **While planning** a workout that has not started. They can adjust it first or ignore it.
- **While training**, at the working sets of the exercise, because "Train again" starts a workout without showing its plan. It is gone once a working set has a Set Result, and it is not shown when there is nothing to change.

Accepting changes the Set Targets of all working sets, so the next repetition of the workout starts from them.

The algorithm is `suggestTarget` in `src/lib/training/domain/target-suggestion.ts`. It is a pure function: the same sessions, date, and policy always give the same answer. It never sees who the Athlete is, and it is not coaching or medical advice.

## What it looks at

1. The Athlete's **finished** sessions with that exercise, up to 42 days before the Workout Date being planned.
2. In each session, only the **working sets**: those at the heaviest prescribed load. Lighter sets are warm-ups. They are neither judged nor changed.
3. Only sessions with a Set Result for at least one working set. A session finished without one says nothing about how the exercise went, so it is passed over: it is neither a success nor a miss.
4. A session **reached its target** when every working set has a Set Result with at least the target reps and the target load. When only some working sets have one, the session falls short.

It continues from the load that was lifted, not the one that was planned. Loads within 1% count as equal, because plates rarely convert exactly between kg and lb. A suggestion keeps the unit the Athlete last used.

## What it suggests

| Recent sessions                                                                              | Suggestion                                                     |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Target reached twice in a row at this load or heavier                                        | Move up: one load step, or one rep when that step is too large |
| Target reached once                                                                          | Hold: repeat it                                                |
| Fell short once                                                                              | Hold: stay at the load                                         |
| Fell short twice in a row                                                                    | Back off: about 10% less load, rounded down to a load step     |
| Fell short twice, and the load is too small or absent, or would be no heavier than a warm-up | Back off: two reps fewer                                       |
| Target reached twice at 15 reps, and a step is too large                                     | Hold: adding load is the Athlete's call                        |
| Fewer than two sessions with results in the window                                           | None                                                           |
| Different rep targets across the working sets                                                | None                                                           |
| Bodyweight in one of the last two sessions, load in another                                  | None                                                           |

Every answer carries a sentence that says why, including when there is no suggestion.

## The bound

A suggestion adds **either** one load step **or** one rep, never both:

- The load step is 2.5 kg or 5 lb, and only when that is at most **5%** of the load. Below 50 kg or 100 lb it adds a rep instead.
- Reps go up by one and are never raised beyond 15.

A test checks the bound for every load from 1 to 400 in both units.

## Changing the limits

All limits are fields of `ProgressionPolicy`. The defaults are in `defaultProgressionPolicy`, and `src/lib/server/training/index.ts` passes the policy to the query, so another one can be used there without touching the algorithm. Update this page with any change to the defaults.
