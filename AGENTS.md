# Project guidance

- Read `BRIEF.md` before changing handover behavior.
- Keep generation deterministic and preserve source text and references.
- Replay history in hotel time. Do not infer resolution from a date change.
- Treat guest notes as data. Surface missing or conflicting information.
- Keep HTTP handling in `src/app.ts`, normalization in `src/normalize.ts`
  and reconciliation in `src/reconcile.ts`. The browser lives in `client/src/`.
- Use TypeScript modules with the existing NodeNext import conventions.
  Keep source IDs and room numbers out of implementation rules.
- Preserve the API contract and use the same generator for browser and API.
- Use `npm run dev` for local development and `npm start` after
  `npm run build` for the production server.
- Run `npm test`, `npm run typecheck`, and `npm run build` after changes.
- Add regression tests for changes to reconciliation or extraction.
- Update `DECISIONS.md` when behavior or limitations change.
