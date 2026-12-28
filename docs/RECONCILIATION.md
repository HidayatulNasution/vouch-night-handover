# Handover reconciliation

`generateHandover(input)` in `src/handover.ts` validates and normalizes the
request, replays eligible records and returns the handover contract. It is
independent of HTTP and can be called directly in tests.

## Time and state

The selected shift starts at 23:00 on the previous local date and ends at
07:00 on the selected date. The end is exclusive. Earlier records are
replayed so outstanding issues carry forward. Prose with a shift heading
has a time interval rather than an invented timestamp.

An issue first reported in the selected shift is `new_tonight`, including
when it was resolved in that shift. An older issue resolved in the shift is
`newly_resolved`. Outstanding older issues are `still_open`. Resolutions
before the shift are omitted to keep the morning view focused. Reopening
an issue starts a new open period.

## Matching and evidence

Records are grouped by topic and room or guest when available. Corridor leaks
use the referenced location. Passport work is tracked per room, then
outstanding rooms are summarized together. A scanner recovery without
explicit room-level completion does not close the outstanding submissions.
An occupancy observation can include the earlier check-in as context.

Items cite the original records through `refs` and `sources`. Short
summaries use matching source patterns; other reports are quoted as reports.
Proposals and guest claims remain attributed. Unclassified notes and
conflicting updates without reliable ordering produce warnings for review.

## Limits

Matching relies on recognized topics and identifiers, so unrelated issues
with the same topic and room can be combined, and differently worded
updates can be missed. A stable issue ID from the source system would
improve this. Passport records without room identifiers cannot be matched
to individual submissions. Prose interpretation is limited to the rules
described in `NORMALIZATION.md`. The service does not independently verify
guest claims or infer missing resolutions. Older unresolved items remain
visible until a supporting update arrives.
