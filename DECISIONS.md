# Decisions

One line per deviation or judgement call.

| Date | Task | Decision | Reason |
|------|------|----------|--------|
| 2026-11-28 | queue | UI tasks moved to `tasks/frontend/`. Tasks 330, 340, 350 and 360 split into a logic half (bots) and a UI half (frontend) | A human frontend developer now owns the UI, so bots and the human don't edit the same files |
| 2026-11-28 | backend §17 | New backend schemas use `zod/v4` (bundled in the installed zod 3.25); `config.ts` stays on the v3 API | v4 has the built-in JSON-Schema export §7.2 asks for, which the AI tool schemas need |
| 2026-11-28 | backend §10.2 | The backend created `src/lib/scan/types.ts` (the `ScanResult` zod schema only, per §10.2, with monitor names taken from §8.8). The orchestrator (task 120) should build on it | The appraisal API must validate scans before the scan layer exists |
| 2026-11-28 | backend §17 | Added a `recalls_json` column to `appraisals` | The findings page needs the recalls again after a reload, and §17.1 has nowhere to keep them |
| 2026-11-28 | backend §17 | Stored JSON that fails validation on read comes back as `null` with a console warning; writes always throw on invalid data | One stale row after a schema change shouldn't break the appraisal list during the demo |
| 2026-11-28 | backend §20 | Vitest aliases `server-only` to Next's bundled empty stub and maps `@/`; the `server-only` package isn't installed | Next already aliases `server-only` itself, so no new dependency is needed |
| 2026-11-28 | backend §20 | `tests/setup.ts` also forces `DATABASE_PATH=:memory:` and unsets `ANTHROPIC_API_KEY` and `APP_PIN` | Tests can never write the real database, use a real key or inherit a PIN from the shell |
| 2026-11-28 | backend §11 | `src/lib/rules/redflags.ts` doesn't exist yet, so PUT `/api/appraisals/:id/scan` stores the scan and returns `redFlags: []`. The seam is `src/app/api/_lib/redflags.ts`; wire `evaluate()` in there when task 0000-140 lands. The backend doesn't write the rules engine | Rules belong to the bots; the API must not wait for them |
| 2026-11-28 | backend §18 | `region` is optional on POST `/api/appraisals` (defaults to `REGION`); GET `/api/appraisals` returns `{ appraisals: [...] }`; PUT scan also returns `notices: string[]` | S1 says region defaults from config; a wrapper object and a notices list can grow without breaking the UI |
| 2026-11-28 | backend §18 | Added POST `/api/pin` (sets an HttpOnly `app_pin` cookie) and GET `/api/pin` (`{ required }`) | Plain links such as the CSV download can't send the `x-app-pin` header |
| 2026-11-28 | backend §12.3 | vPIC and recall fixtures live in `src/lib/enrich/fixtures/` (not `src/lib/sim/fixtures/`), shaped like the raw NHTSA responses and looked up by VIN and make/model/year | `src/lib/sim` belongs to the bots; raw-shaped fixtures exercise the same mapping code as live mode |
| 2026-11-28 | backend §12 | Mock mode reads fixtures directly and skips `vin_cache` / `recall_cache`; live recalls fall back to a stale cache entry when NHTSA is down | Fixtures are instant, and editing them shouldn't leave stale cache rows; stale recalls beat none |
| 2026-11-28 | backend §18 | POST `/api/recalls` returns `{ recalls, lookupUrl }`; added PUT `/api/appraisals/:id/vehicle` for a hand-entered vehicle (kept over later VIN decodes) | §12.2 requires the official VIN lookup link next to recalls; §12.1 needs somewhere to save a manual vehicle |
