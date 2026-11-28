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
