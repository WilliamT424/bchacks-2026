# Goals

The planners read this before proposing every task. Full detail is in PLAN.md. Keep this file under 4000 characters.

## What we're building
Trade-in Truth: an old Android phone plus a cheap Bluetooth OBD-II adapter does a read-only scan of a car. It shows
hidden problems (for example, codes that were recently cleared), uses AI to rank likely repairs, finds parts with
prices and links, builds a parts order, and gives the customer a plain-English report.
Users: used-car appraisers, parts counters, and car owners. Event: AFTERLIFE hackathon, "give old tech a second life".

## Tech stack
Next.js (App Router), TypeScript strict, Tailwind, zod, SQLite (better-sqlite3 + drizzle), Vitest, Playwright,
@anthropic-ai/sdk. Web Bluetooth in Chrome on Android. No component library.

## The demo that must always work
Demo car "cleared-jetta" → scan → red flag "codes cleared 9 miles ago, P0420 still in memory" → diagnosis →
parts → estimate → parts order CSV → customer report link.

## Who builds what
A human frontend developer builds the UI: pages and layouts in `src/app` (except `src/app/api`),
`src/components`, `src/styles` and the Playwright tests. Their backlog is `tasks/frontend/`.
Bots build the logic the UI calls: `src/lib`, `src/app/api` route handlers, `kb/`, unit and integration tests.

## Priorities (most important first)
1. Anything broken in the demo flow above
2. Smaller versions of failed tasks
3. Missing tests for parsers, decoders, red-flag rules and estimate math (PLAN.md §20)
4. Typed errors, fallbacks and mock data the error branches need (PLAN.md §6)

## PLAN.md sections (name the relevant one in every task)
§8 OBD layer, §9 mock car, §10 scan, §11 red flags, §12 VIN and recalls, §13 AI diagnosis, §14 parts finder,
§15 estimate, §16 UI, §17 database, §18 API, §19 config, §20 testing

## Never propose
- UI work: pages, components, styles, layout, Playwright tests (the frontend developer owns these)
- Anything that writes to the car (clearing codes, coding, actuator tests)
- Accounts, payments, real ordering, DMS integration, iOS Bluetooth
- New frameworks or paid services not already in PLAN.md
- Features outside PLAN.md section 4
- Deleting or weakening tests
- Stretch (P2) features while demo tasks are still queued or failed

## Safety rules (PLAN.md §5)
Read-only OBD with an allowlist. No invented part numbers, prices or URLs. Neutral wording about cleared codes.
No customer names sent to AI. Tests never use the network. No secrets in git.
