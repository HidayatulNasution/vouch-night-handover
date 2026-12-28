# Input normalization

`normalizeHandoverInput(input)` validates the request with Zod and returns
the parsed request and a list of `NormalizedRecord` values. Invalid input
throws a Zod error. The HTTP handler validates the request and returns a
4xx response for invalid input.

## Representation

- Event descriptions and prose excerpts are preserved verbatim. Prose IDs are
  generated in input order and avoid collisions with supplied event IDs.
- Events retain their timestamp and reported status. Prose entries retain
  shift dates from Markdown headings and have no invented timestamp.
- Topics and room identifiers are extracted using reusable English and
  Mandarin patterns. Facts are verbatim sentence excerpts, not generated
  paraphrases. Later reconciliation must decide which excerpts support a claim.
- Markers identify unknown topics or statuses, inferred heading years,
  uncertain reports, possible occupancy conflicts, and missing approvals.
- Relative dates use the source's local date or the possible dates of its
  shift. A prose entry without an exact time may have multiple candidate
  dates. The selected morning is never substituted for the entry date.

## Limits

The parser handles Markdown headings with ISO dates or English day/month
dates, paragraphs, and lists. When a heading omits the year, it selects the
closest year to the requested morning and marks the inference. Headings that
lack a usable date leave the shift unknown. For yearless archives far from
the requested date, supply explicit years.

Topic and status recognition uses a limited vocabulary. Unrecognized
languages, indirect references, multiple issues in one paragraph, and
negation outside the supported patterns may require manual review. Unknown
statuses are retained as unknown. Sentence excerpts and markers are not
proof of semantic correctness. Cross-record contradictions and issue
matching belong to the reconciliation stage.

The hotel timezone currently accepts fixed offsets such as `+08:00`.
Daylight-saving transitions and named IANA zones are outside this version.
Timestamps must include seconds and an explicit offset or `Z`.
