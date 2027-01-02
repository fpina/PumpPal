# Undo the last Set Result

One tap records a set, so one wrong tap records a wrong one. An Athlete can take back the Set Result recorded last, as long as it belongs to the running Training Segment. This narrows ADR 0001 and decision 5 of ADR 0007, which allowed no correction at all.

Undoing deletes the Set Result, clears the rest, and makes its set the active one, so it can be recorded again. The one before it is then the last and can be undone too. Undoing a set that is already open succeeds without a change, so a lost response can safely be retried.

Nothing older can change. Finishing closes the Training Segment, and reopening starts a new one, so the results of a finished session stay as they were. Progress, Personal Bests, and Previous Performance are derived from Set Results, so they need no repair.

We rejected editing any Set Result at any time, because that still needs the revision model ADR 0001 describes. We rejected keeping undone results, because a wrong tap is not something the Athlete performed. We rejected asking for confirmation, because recording the set again reverses an undo.
