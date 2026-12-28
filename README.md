# Vouch Night-Shift Handover

A Node.js service and React dashboard that reconcile structured front-desk
events with relief staff notes. The dashboard calls the same
`POST /handover` endpoint available to API clients.

## Architecture

Express validates requests with Zod and calls the deterministic generator.
The generator normalizes both input formats, replays history in hotel time,
and returns prioritized items with source references and warnings. React
loads the supplied demo feed and displays the API response. No model or
database is required at runtime.

## Prerequisites and installation

Use Node.js 20 or later and npm. Run from the repository root.

```sh
npm ci
```

## Development and browser

```sh
npm run dev
```

Open http://127.0.0.1:5173. The development API listens on port 3000.
Select 29 or 30 May 2026 to inspect the handover and expand each item's
original evidence.

For a production build and local server:

```sh
npm run build
npm start
```

Open http://127.0.0.1:3000. Set `PORT` to use a hosting platform's port.
The production server serves the built browser and API together.

## API

Send `Content-Type: application/json` to `POST /handover`. The request has
this shape.

```json
{
  "hotel": { "id": "lumen-sg", "name": "Lumen Boutique Hotel", "timezone": "+08:00" },
  "events": [],
  "proseText": "",
  "morningDate": "2026-05-30"
}
```

Events contain `id`, `timestamp` with an offset, `type`, `description`,
`status` (`resolved`, `unresolved`, or `pending`), and optional nullable
`room` and `guest`. The hotel timezone is a fixed offset. The response
contains `morningDate`, `items`, `sources`, and `warnings`. Each item has
`text`, `priority` (`act`, `pending`, or `fyi`), `state`
(`still_open`, `newly_resolved`, `new_tonight`, or `resolved_earlier`),
and `refs`. Each reference maps to a `sources` entry with original `text`.
Invalid requests return 4xx. Generation failures return 500. An empty
valid feed returns 200 with a warning.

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

Deploy as one Node.js web service. Use `npm ci && npm run build` as the
build command and `npm start` as the start command. The server reads the
platform's `PORT` and serves the built browser and API on the same origin.
The sample feed is bundled into the browser build.

The repository also includes a Dockerfile. With a running Docker engine,
build with `docker build -t vouch-handover .` and run with
`docker run --rm -p 3000:3000 vouch-handover`.

Local production verification used `PORT=4179`. The browser loaded both
sample mornings and displayed expandable source evidence. The sample
`curl` request above returned valid responses for both dates, with all item
references present in `sources`.

## Live deployment

- [GitHub repository](https://github.com/HidayatulNasution/vouch-night-handover)
- [Browser](https://vouch-night-handover.fly.dev/)
- [API endpoint](https://vouch-night-handover.fly.dev/handover)

The public health endpoint returned 200. Both sample POST requests succeeded
with all item references present. Reproduce the May 30 request from the root
in Git Bash.

```sh
node scripts/sample-request.mjs 2026-05-30 sample-request.json
curl --fail-with-body -X POST https://vouch-night-handover.fly.dev/handover \
  -H "Content-Type: application/json" \
  --data-binary @sample-request.json
```

Use `2026-05-29` in the first command to verify the earlier morning.
Fly.io uses the checked-in `fly.toml` and Dockerfile.

## Design notes

See [DECISIONS.md](DECISIONS.md), [normalization](docs/NORMALIZATION.md),
and [reconciliation](docs/RECONCILIATION.md). The parser uses deterministic
English and Mandarin patterns, with warnings for unclassified or ambiguous
entries. See the limitations before relying on unfamiliar logs.
