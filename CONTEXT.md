# PumpPal

PumpPal helps an Athlete prescribe workouts, perform training, and retain an accurate record of what was planned and what occurred.

## Language

**Athlete**:
A person who plans and performs training in PumpPal.
_Avoid_: User, account holder

**Workout Prescription**:
The exercises, Set Targets, ordering, and rest guidance an Athlete intends to perform.
_Avoid_: Template, routine, workout plan

**Training Session**:
One Athlete's performance of a Workout Prescription, including lifecycle, timing, and Set Results.
_Avoid_: Workout log, live workout

**Set Target**:
The prescribed reps, load, load unit, and rest guidance for one set.
_Avoid_: Planned set, expected set

**Prescription Exercise**:
One ordered Catalog Exercise or Custom Exercise selection inside a Workout Prescription, including exercise-specific notes and its Set Targets.
_Avoid_: Workout exercise, junction entry

**Set Result**:
The reps and load an Athlete actually performs for a Set Target.
_Avoid_: Actual set, completed set

**Set Progress**:
Where one Set Target stands within a Training Session: planned, active, completed, or skipped. It belongs to the session, never to the prescription.
_Avoid_: Set status, completed flag

**Previous Performance**:
The Set Results of an exercise from the most recent earlier Training Session in which the Athlete performed it, matched set by set with the current session.
_Avoid_: Last workout, history

**Personal Best**:
A Set Result that improves on all of an Athlete's earlier Set Results for an exercise by load, reps at the same load, or estimated one-rep max.
_Avoid_: Record, PR

**Training Volume**:
The reps of a Set Result multiplied by its load, added up over completed sets. A set without a load has none, because an Athlete's bodyweight is unknown.
_Avoid_: Tonnage, workload

**Estimated Max**:
The heaviest load an Athlete could probably lift once, derived from a Set Result as load × (1 + reps ÷ 30). An estimate, never a Set Result.
_Avoid_: 1RM, max lift

**Working Set**:
A set at the heaviest prescribed load of an exercise in one Workout Prescription. Lighter sets are warm-ups.
_Avoid_: Top set, main set

**Target Suggestion**:
An optional next target for the Working Sets of an exercise, derived from recent finished Training Sessions and always given with its reason. It changes a Set Target only when the Athlete accepts it.
_Avoid_: Recommendation, coaching, auto-progression

**Training Segment**:
One continuous timed interval within a Training Session. Reopening a finished Training Session begins another segment without rewriting earlier segments.
_Avoid_: Timer interval, resume period

**Workout Date**:
The calendar day an Athlete assigns to a Workout Prescription, independent of timezone or time of day.
_Avoid_: Workout timestamp, session date

**Session Instant**:
A precise moment when a Training Session event occurred, such as starting, completing a set, or finishing.
_Avoid_: Session date, calendar time

**Elapsed Duration**:
The amount of active time accumulated during a Training Session.
_Avoid_: Duration timestamp, elapsed date

**Transition Outcome**:
A typed result from a Training Session command: either a named successful transition or a meaningful `not_found`/`invalid_transition` rejection.
_Avoid_: Generic domain exception, form error

**Workout Builder**:
The application module that runs every command on a Workout Prescription: creation, editing, repetition, deletion, and Prescription Exercise and Set Target management.
_Avoid_: Workout service, route action service

**Builder Command Outcome**:
A typed result from a Workout Builder command: either a named success or a meaningful `not_found`, `invalid_transition`, or `conflict` rejection. Unexpected infrastructure failures remain operational errors.
_Avoid_: Generic domain exception, form error

**Session Capability**:
A stable statement from the training read model describing an action currently available to an Athlete, such as starting, finishing, completing a Set Target, or editing the Workout Prescription.
_Avoid_: UI state guess, route permission

**Exercise Catalog**:
The combined collection of shared Catalog Exercises and an Athlete's private Custom Exercises that may be added to a Workout Prescription.
_Avoid_: Exercise library, master list

**Catalog Exercise**:
A curated exercise visible to every Athlete and owned by PumpPal rather than an individual Athlete.
_Avoid_: Global exercise, system exercise

**Custom Exercise**:
An exercise owned by one Athlete and visible only to that Athlete. Its normalized name is unique among that Athlete's Custom Exercises.
_Avoid_: Personal exercise, user exercise

## Interface wording

The terms above are for code, tests, and issues. What an Athlete reads uses everyday words instead, in English or in Portuguese (Portugal), which addresses them as "tu":

| Term                                   | In English                                          | In Portuguese                       |
| -------------------------------------- | --------------------------------------------------- | ----------------------------------- |
| Workout Prescription, Training Session | workout                                             | treino                              |
| Prescription Exercise, Custom Exercise | exercise                                            | exercício                           |
| Set Target                             | set, or target when it stands next to what was done | série, ou objetivo                  |
| Set Result                             | what you did, as in "Did 8 × 60 kg"                 | o que fizeste ("Fizeste 8 × 60 kg") |
| Set Progress                           | to do, now, done, skipped                           | por fazer, agora, feita, saltada    |
| Training Segment                       | part, shown only when there is more than one        | parte                               |
| Reopen                                 | continue                                            | continuar                           |
| Personal Best                          | personal best, new best                             | recorde pessoal, novo recorde       |

All texts are in `src/lib/i18n/portuguese.ts`, with the English text as the key (ADR 0010).
