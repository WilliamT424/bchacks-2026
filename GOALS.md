# Goals

The planners read this before proposing every task. Full detail is in PLAN.md. Keep this file under 4000 characters.

## What we're building
Trade-in Truth: an old Android phone plus a cheap Bluetooth OBD-II adapter does a read-only scan of a car and
produces a signed report two strangers can both trust. It shows hidden problems (for example, codes that were
recently cleared), and the buyer checks the report on their own phone via a QR code; an edited copy fails.
AI diagnosis and parts are support. Next: a test-drive recorder, then before/after scan comparison (PLAN.md v2).
Users: used-car appraisers, parts counters, and car owners. Event: AFTERLIFE hackathon, "give old tech a second life".

## Tech stack
Next.js (App Router), TypeScript strict, Tailwind, zod, SQLite (better-sqlite3 + drizzle), Vitest, Playwright,
@anthropic-ai/sdk. Web Bluetooth in Chrome on Android. No component library.

## The demo that must always work
Demo car "cleared-jetta" → scan → red flag "codes cleared 9 miles ago, P0420 still in memory" → signed report
and QR → verify page says "Verified" → an edited copy says "Changed".

## Who builds what
Humans (with Claude Code) build the UI and the server: pages, components, styles, Playwright tests,
`src/app/api`, `src/lib/{db,ai,enrich,parts,report,estimate,order}` and `kb/`. The UI backlog is `tasks/frontend/`.
Bots build the car side: the OBD layer, mock car scenarios, scan orchestrator and red-flag rules
(`src/lib/{obd,sim,scan,rules,drive,compare}`) and their unit tests. The red-flag rules, confidence and copy already exist
in `src/lib/rules`; only extend them.

## Priorities (most important first)
1. Anything broken in the demo flow above
2. Car side for the live demo: Web Bluetooth transport and adapter quirks (bots/orchestrator.md)
3. Test-drive recorder logic in `src/lib/drive` (idea 2), then scan comparison in `src/lib/compare` (idea 3)
4. Smaller versions of failed tasks
5. Missing tests for parsers, decoders, red-flag rules and drive rules (PLAN.md §20)
6. Typed errors, fallbacks and mock data the error branches need (PLAN.md §6)

## PLAN.md sections (name the relevant one in every task)
§8 OBD layer, §9 mock car, §10 scan, §11 red flags, §12 VIN and recalls, §13 AI diagnosis, §14 parts finder,
§15 estimate, §16 UI, §17 database, §18 API, §19 config, §20 testing

## Never propose
- UI or server work: pages, components, styles, Playwright tests, API routes, database, AI, parts, estimate, reports
- Anything that writes to the car (clearing codes, coding, actuator tests)
- Accounts, payments, real ordering, DMS integration, iOS Bluetooth
- New frameworks or paid services not already in PLAN.md
- Features outside PLAN.md section 4
- Deleting or weakening tests
- Stretch (P2) features while demo tasks are still queued or failed

## Safety rules (PLAN.md §5)
Read-only OBD with an allowlist. No invented part numbers, prices or URLs. Neutral wording about cleared codes.
No customer names sent to AI. Tests never use the network. No secrets in git.
