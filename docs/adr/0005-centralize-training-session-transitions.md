# Centralize Training Session transitions

_ADR 0007 moved this behavior into the `src/lib/training/` domain and gave the session its own tables. The transitions below still hold, apart from the two repeated submissions marked "unchanged"._

PumpPal owns Training Session lifecycle, Set Target state, timing, rest deadlines, transaction boundaries, and row locks in one server module. SvelteKit adapters submit commands and translate typed outcomes; they do not reconstruct transition rules. Detail and live views receive stable capabilities from the module instead of inferring available actions from persistence fields.

## Training Session transitions

| Current state | Command | Result                  | Meaning                                                                                                           |
| ------------- | ------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `planned`     | start   | `active` / `started`    | Records the first Session Instant and opens one Training Segment.                                                 |
| `active`      | start   | `active` / `resumed`    | Idempotently resumes the existing session without opening another segment.                                        |
| `active`      | finish  | `finished` / `finished` | Closes the open segment, accumulates Elapsed Duration, clears rest, and returns any active Set Target to planned. |
| `finished`    | reopen  | `active` / `reopened`   | Opens a new Training Segment while preserving first finish, prior segments, and Set Results.                      |

Every other state/command pair returns `invalid_transition`. A command against a Training Session or Set Target that is not owned by the Athlete returns `not_found`.

## Set Target transitions

Set Target commands and Set Result recording are legal only while their Training Session is active.

| Current state | Activate Set Target | Record Set Result                       | Skip Set Target  |
| ------------- | ------------------- | --------------------------------------- | ---------------- |
| `planned`     | `active`            | `completed` with a Set Result           | `skipped`        |
| `active`      | idempotent `active` | `completed` with a Set Result           | `skipped`        |
| `skipped`     | `active`            | invalid                                 | unchanged        |
| `completed`   | already recorded    | unchanged if equal, or already recorded | already recorded |

Recording needs no activation: the set that is up next is recorded with one tap, because a step that only announces a set doubled the taps of every session. Activation remains the way to do another set first, and recording one Set Target leaves an active other one as it is. A skipped target has to be activated before it can be recorded, so a tab that is behind cannot undo a skip.

Activating one Set Target returns any other active target in the same Training Session to planned. Activating one after the rest is over also clears the rest deadline. A completed target answers `already_recorded` instead of `invalid_transition`, so a tab that is behind can say that the set has a Set Result and that nothing replaced it. Recording an equal Set Result or skipping again succeeds without a change, because a phone in a gym often loses the response and has to retry. Completing a target preserves its prescription, records its Set Result and completion Session Instant, and derives the persisted rest deadline. The last Set Result of the running Training Segment can be undone, which makes its target `active` again and clears the rest (ADR 0009). Rest dismissal is an idempotent command available only to an active Training Session.

## Persistence and concurrency

Commands lock the Athlete-owned Training Session row before checking and applying transitions, so concurrent requests serialize against one lifecycle state. PostgreSQL also enforces a partial unique index allowing at most one open Training Segment per Training Session. Missing open-segment state during finish is treated as an operational invariant failure rather than a domain rejection.

We rejected route-owned state checks because they race with mutations and duplicate domain meaning. We also rejected silently correcting completed Set Results during reopen; reopening remains the append-only continuation defined in ADR 0001.
