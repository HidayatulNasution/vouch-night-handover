# Submission checklist

## Repository and deployment

- Candidate repository URL — not available. The configured origin is the
  [Vouch assessment repository](https://github.com/Vouch-SG-Pte-Ltd/full-stack-engineer-assessment).
  It is the upstream repository and should not be used as the candidate URL.
- Public browser URL — not available.
- Public API URL — not available.
- Local production verification used `http://127.0.0.1:4179/` and
  `http://127.0.0.1:4179/handover`. The test server has been stopped.
- Deployment configuration — `Dockerfile` and Node build/start instructions
  in `README.md`. The Docker engine was unavailable during verification.

## Verified locally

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

1. Publish the full existing history to an authorized candidate-owned repository
   and record its URL. The current branch is `main` and is five commits ahead
   of the upstream tracking branch.
2. Deploy one Node service with the commands in `README.md`. Record the real
   browser and API URLs, then repeat the curl and browser checks for both dates.
3. Add a full AI conversation export if required and available. Complete the
   time record in `DECISIONS.md` if the times were recorded.
4. Reply to the assessment email with the required deliverables after review.
