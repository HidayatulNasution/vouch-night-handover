# Decisions

## Scope

One Express service accepts structured events and prose, generates a
handover, and serves the React production build. The browser calls the
same API. History is replayed per request, which keeps the assessment
independent of a database, queue, or separate worker.

## Reconciliation

The shift runs from 23:00 to 07:00 in the hotel's fixed offset, with the
end excluded. Earlier records carry outstanding work forward. An explicit
resolution closes a matching issue, and a later open report can reopen it.
Matching uses topic and room or guest. Passport submissions are tracked
per room and summarized together. Scanner recovery alone does not close
the submission backlog. Older resolved issues are omitted.

## Grounding and ambiguity

Items reference original event descriptions or verbatim prose excerpts.
Recognized patterns produce short summaries. Other reports are quoted
with attribution. Unknown notes, conflicting update order, occupancy
discrepancies, missing approvals, and relative departure dates are flagged
for review. Guest claims remain attributed. No model runs in the
generation pipeline.

## AI assistance and verification

Codex helped most with reconciliation and regression tests. It also
assisted with normalization, API and browser implementation.

One AI-produced claim was that scanner recovery does not complete the
passport backlog. The original `evt_0019` reports the scanner back online
and four passports still needing submission. The test in
`tests/acceptance.test.ts` checks the source and the open handover item.
`npm test` passed 48 tests in the latest full run.

The review also changed conflicting-order summaries to request source
review. The synthetic conflicting-shift test in `tests/handover.test.ts`
checks this behavior. Commit `6d9e258` narrowed the cancellation-call
summary to reports explicitly describing a call. Its regression test
checks that a denied call is not summarized as a reported call.
The initial implementation is in `d7681ff`.

The first normalization test run failed to identify the Mandarin
no-show room number. The parser was updated to recognize a leading
number before Chinese text. `npm test` then passed the 17 tests present
at that time. No separate correction commit was made at that stage.

## Deferred work and limitations

- No persistent store or worker was added. The request supplies history
  and the service recomputes the result, keeping this slice small.
- No model service was added. Deterministic patterns keep the result
  reproducible and avoid a runtime model dependency.
- Prose extraction uses limited English and Mandarin patterns. Unfamiliar
  languages, indirect references, mixed topics, and complex negation
  may need manual review.
- Topic and room matching can merge unrelated incidents. Stable issue IDs
  would improve matching.
- Fixed timezone offsets are supported. Named zones and daylight-saving
  transitions are not implemented.
- Browser failure and retry flows do not yet have automated UI tests.
  Public deployment URLs and verification instructions are in `README.md`.

## Hours 3–6

Add multilingual evaluation fixtures and ambiguous-update tests, introduce
stable issue identifiers, and automate browser failure and retry checks.
Then verify the chosen hosting deployment with both sample mornings.

## Surprise

The scanner can be online while four passport submissions remain
outstanding. Device recovery and completion of the work require separate
evidence.

## Time record

- Start — candidate to complete if recorded.
- Stop — candidate to complete if recorded.
- Total focused time — candidate to complete if recorded.

Exact start and stop times were not recorded in the workspace.
