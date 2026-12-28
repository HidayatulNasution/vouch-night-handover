# Vouch Night-Shift Handover

A Node.js service and React dashboard that reconcile structured front-desk
events with relief staff notes. The dashboard calls the same
`POST /handover` endpoint available to API clients.

## Run locally

Use Node.js 20 or later.

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:5173. The development API listens on port 3000.
Select 29 or 30 May 2026 to inspect the handover and expand each item's
original evidence.

For a production build:

```sh
npm run build
npm start
```

Open http://127.0.0.1:3000. Set `PORT` to use a hosting platform's port.

## API

Send JSON with `hotel`, `events`, `proseText`, and `morningDate` to
`POST /handover`. The response contains `morningDate`, `items`, `sources`,
and `warnings`. Each item has text, a priority, a reconciliation state,
and source IDs. Invalid requests return 4xx. Generation failures return 500.
An empty valid feed returns 200 with a warning.

Generate a full example request from the supplied files and call the API.

```sh
node scripts/sample-request.mjs 2026-05-30 sample-request.json
curl -X POST http://127.0.0.1:3000/handover \
  -H "Content-Type: application/json" \
  --data-binary @sample-request.json
```

On PowerShell, use `curl.exe` and quote the file argument as
`"@sample-request.json"`. The script can also print JSON to standard output
when the output path is omitted. `GET /health` reports service health.

## Checks

```sh
npm test
npm run typecheck
npm run build
```

The tests cover both supplied mornings, source references, cutoff and
relative dates, synthetic issue history, HTTP validation, and generation
failure behavior.

To regenerate the reviewed example handovers after building, run
`node scripts/generate-handovers.mjs`. The outputs are in `examples/`.

## Deployment

The repository includes a Dockerfile for a single service. Build with
`docker build -t vouch-handover .` and run with
`docker run --rm -p 3000:3000 vouch-handover`. A Node hosting service can
instead use `npm ci && npm run build` as its build command and `npm start`
as its start command. Set the platform-provided `PORT` if needed.

No public deployment URL has been established in this workspace. After
deployment, replace the local base URL in the example with the public
service URL and verify both mornings with the sample request.

## Design notes

See [DECISIONS.md](DECISIONS.md), [normalization](docs/NORMALIZATION.md),
and [reconciliation](docs/RECONCILIATION.md). The parser uses deterministic
English and Mandarin patterns, with warnings for unclassified or ambiguous
entries. See the limitations before relying on unfamiliar logs.
