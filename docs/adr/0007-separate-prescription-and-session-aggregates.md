# Separate the Workout Prescription and Training Session aggregates

A Workout Prescription and its Training Session are two aggregates with their own tables, stores, and pure domain modules in `src/lib/training/`. One `workout` row used to hold both, so every command had to know which columns the other owned. This replaces the single-module implementations described in ADR 0005 and ADR 0006; the transition tables and outcomes they define still hold.

## Decisions

1. **When a prescription freezes.** It stays editable during the first session, so an Athlete can adjust what is left to do. A completed Set Target freezes immediately, and the whole prescription freezes for good at the first finish. The session therefore needs no copy of its targets.
2. **Zero or one session per prescription.** Training again means repeating the prescription. A planned session or planned set is the absence of a row, not a stored state, so nothing about a session exists before it starts.
3. **Set Progress** names where a Set Target stands within a Training Session. The session owns it; the prescription never stores it.
4. **Deletion.** A prescription can be deleted, along with its session, until it has a Set Result or was ever finished. A session started by accident is not history.
5. **Correction.** Completed Set Results stay uneditable, as ADR 0001 decided. Correction still needs its own revision model. ADR 0009 lets an Athlete undo only the last one while training.

## Structure

- `domain/` holds immutable values and functions that return the next state or a rejection. It imports nothing outside itself.
- `application/` runs one command in one unit of work through ports named after the domain. There is no generic repository.
- `infrastructure/postgres/` maps rows and takes locks. It decides nothing.
- `src/lib/server/training/` wires them together with the real database and clock.

ESLint rejects an import that points outward. Every command locks the prescription row, including session commands: the two aggregates constrain each other (a finished session freezes its prescription), and one lock keeps them consistent without a deadlock order to remember.

We rejected duplicating targets into the session, because decision 1 already guarantees they cannot change underneath a result. We rejected forbidding deletion as soon as a session starts, because an accidental start would then leave a workout nobody can remove.
