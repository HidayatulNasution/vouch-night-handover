# Decisions

## What was built

One Express service generates handovers from request data and serves the
React browser build. The browser uses the same endpoint as other clients.
The service replays history per request, so this slice needs no database,
queue, or separate worker.

## Reconciliation

The local shift runs from 23:00 to 07:00, with the end excluded. Earlier
records establish outstanding work. A later explicit resolution can close
an issue, and a later open report can reopen it. Matching uses topic and
room or guest. Passport submissions are tracked per room and summarized
together. Device recovery alone does not close the submission backlog.
Resolved historical issues are omitted from the morning view.

## Grounding and ambiguity

Each item references original descriptions or verbatim prose excerpts.
Recognized patterns produce short summaries. Other reports are quoted
with attribution. No model runs in the generation pipeline. Unclassified
notes, conflicting update order, uncertain occupancy, missing approval,
and relative departure dates are surfaced for review. A reported guest
claim remains a claim. The browser displays evidence as text.

## AI assistance and verification

Codex helped most with reconciling the source history and designing
regression tests. It also helped implement normalization, the API, and
the browser. One verified claim was that scanner recovery does
not complete the passport backlog. The original `evt_0019` says the
scanner is back online and four passports still need submission.
`tests/acceptance.test.ts` checks both the source and the open handover
item. `npm test` passed 48 tests on the latest verification run.

The review also changed conflicting-order summaries to request source
review instead of repeating a potentially misleading latest report.
The original conflicting shift fixture was checked against the
reconciliation behavior in `tests/handover.test.ts`.
`npm test` passed, including the new future-only feed case.
The initial implementation is in `d7681ff`. Commit `6d9e258` narrows
the cancellation-call summary to reports that explicitly describe a call.
The new regression test checks that a denied call is not summarized as
a reported call. The full test suite, typecheck, and build passed.

Another observed correction was the Mandarin room-number extraction.
The first normalization test run failed to identify the no-show room.
The room parser was updated to recognize a leading number before
Chinese text, and `npm test` then passed all 17 tests present at that time.

## Limits and work deferred

- The prose parser uses a limited vocabulary. Unfamiliar languages,
  indirect references, mixed topics and complex negation need review.
- Topic and room matching can merge unrelated incidents. A stable issue ID
  would improve matching.
- Fixed timezone offsets are supported. Named zones and daylight-saving
  transitions are not implemented.
- No persistent store, model service, or production monitoring backend
  was added within the assessment scope.
- Public deployment, a candidate-owned GitHub remote, and final submission
  remain to be completed.

## Hours 3–6

Add evaluation fixtures for additional languages and ambiguous updates,
introduce stable issue identifiers, and test the browser's failure and retry
flows automatically. Then validate the service on the chosen hosting
platform and record operational feedback.

## Surprise

The scanner can be back online while four passport submissions remain
outstanding. Device state and work completion need separate evidence.

## Time

Exact start and stop times were not recorded in the workspace. Add the
actual times if available before submission.
