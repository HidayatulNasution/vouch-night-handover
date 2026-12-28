# Submission checklist

## Repository and deployment

- [Candidate repository](https://github.com/HidayatulNasution/vouch-night-handover)
- [Public browser](https://vouch-night-handover.fly.dev/)
- [Public API](https://vouch-night-handover.fly.dev/handover)
- Local production verification used `http://127.0.0.1:4179/` and
  `http://127.0.0.1:4179/handover`. The test server has been stopped.
- Deployment configuration — `Dockerfile` and `fly.toml`.

## Verification

Run the production server with `PORT=4179` after building. The following
PowerShell commands reproduce the sample request used for local verification.

```powershell
node scripts/sample-request.mjs 2026-05-30 sample-request.json
curl.exe --silent --show-error --fail-with-body -X POST http://127.0.0.1:4179/handover -H "Content-Type: application/json" --data-binary "@sample-request.json"
```

- `npm test` — 48 tests passed across 5 files.
- `npm run typecheck` — passed.
- `npm run build` — passed.
- Local curl verification for 2026-05-29 returned 13 items, 22 sources and
  3 warnings. For 2026-05-30 it returned 18 items, 28 sources and 5 warnings.
  All item references existed in the respective source maps.
- Public curl verification returned the same counts for both dates, with all
  item references present. The public health endpoint returned 200.
- The local production browser displayed both mornings and expandable evidence.

## Review and limitations

- AI conversation excerpt — [docs/AI-CONVERSATION.md](docs/AI-CONVERSATION.md).
  It contains selected excerpts. A full conversation export is not present.
- Known limitations — deterministic prose patterns, fixed timezone offsets,
  topic/room matching without stable issue IDs, and no automated browser
  failure/retry tests. See [DECISIONS.md](DECISIONS.md).
- Generated examples in `examples/` are intentionally tracked. Build output,
  dependencies and the local sample request are ignored. No standalone local
  credential files appear in the tracked file list.

## Remaining actions

1. Commit and push the final documentation updates to the candidate repository.
2. Add a full AI conversation export if required and available. Complete the
   time record in `DECISIONS.md` if the times were recorded.
3. Reply to the assessment email with the required deliverables after review.
