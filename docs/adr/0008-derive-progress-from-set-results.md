# Derive progress and suggestions from Set Results

Volume, Personal Bests, Estimated Max, and Target Suggestions are calculated from the Athlete's Set Results whenever a page asks for them. Nothing derived is stored. Because Set Results never change once recorded, a stored total could only repeat them or disagree with them, and a better formula applies to the whole history at once.

The cost is that the progress page reads the Athlete's complete history: about 0.1 seconds for 20,000 Set Results, or eight years of training ([measurements](../query-plans/training-queries-2026-12-29.md)). Revisit this if that page becomes slow for a real Athlete; a weekly rollup per exercise would then be the first thing to try.

We rejected maintaining totals when a Training Session finishes, because every change to a formula would need a backfill.
