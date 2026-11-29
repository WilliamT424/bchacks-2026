# CLAUDE.md

Guidance for Claude Code in this repository.

## Project

Trust The Trade-in (formerly Vouch and Trade-in Truth): a read-only OBD-II car scanner web app for used-car deals and
trade-ins, run on an old Android phone. Its signed scan report lets a buyer check it wasn't changed. The name is
`APP_NAME` in `src/lib/brand.ts`.

- [PLAN.md](PLAN.md) is the source of truth for scope, behaviour and design. It is large; read only the sections you need.
- [AGENTS.md](AGENTS.md) has the rules that must never be broken and the code boundaries. They apply to you too.
- Stack: Next.js App Router, TypeScript strict, Tailwind, zod, SQLite with drizzle, Vitest, Playwright.
- UI: Apple (iOS 26/27) dark mode. [docs/design.md](docs/design.md) is the design system; use its tokens and the
  components in `src/components/ui.tsx`, not new hex colours.
- Overnight loops are described in [bots/README.md](bots/README.md).

## Commands

`npm install`, `npm run dev`, `npm run check` (typecheck, lint, test), `npm run build`, `npm run db:reset` (deletes
`./data/app.db` only). `npm run test:e2e` builds the app, starts it on port 3123 in mock modes and walks the demo
path in `tests/e2e` (needs `npx playwright install chromium` once; not part of `check`).
`npm run dev:ca` starts the dev server trusting Windows' certificates (antivirus HTTPS scanning breaks live AI otherwise).
`npm run demo:prewarm` warms the live AI cache against a running app before a demo.
`npm run eval:ai` is the LIVE AI eval (PLAN.md §13.7) and `npm run chat:check` the LIVE chat check: human-run only, need
Anthropic credentials, never run them in tests. Every AI feature is described in [docs/ai.md](docs/ai.md).

Backend layout: route handlers in `src/app/api/**` (shared helpers in `src/app/api/_lib`, public demo routes in
`src/app/api/demo`), server code in `src/lib/{db,ai,enrich,parts,report}` (the AI's domain skill, Markdown plus
its loader, in `src/lib/ai/skills`; see [docs/ai.md](docs/ai.md)), pure logic in
`src/lib/{estimate,order,rules,errors}` (red-flag rules and copy, the error catalog), demo scans in `src/lib/demo`,
data in `kb/`. Every API error comes from `src/lib/errors/catalog.ts` via `apiError()`. Tests that touch SQLite or
Node crypto start with `// @vitest-environment node`. The API is documented in [docs/api.md](docs/api.md) and
[docs/scan-format.md](docs/scan-format.md), the signed scan report in [docs/signed-report.md](docs/signed-report.md).

## Branches and ownership

- `main` is the humans' branch. The bots push only to `overnight` and `task/*` (see bots/README.md), with one
  exception: with `--base main`, the task writers push new task files (only files under `tasks/`) to `main` and open a
  GitHub issue for each, and workers open pull requests into `main` that close those issues. A human merges them.
- Improvement pull requests (including `/improve`) branch from `overnight` and target `overnight`, never `main`.
- The human frontend developer owns the UI: pages and layouts in `src/app` (except `src/app/api`),
  `src/components`, `src/styles` and the Playwright tests. The UI backlog is `tasks/frontend/`.
- This session also owns the server: `src/app/api`, `src/lib/{db,ai,enrich,parts,report,estimate,order,demo,errors}` and `kb/`.
- The bots own the car side: `src/lib/{obd,sim,scan,rules,drive}`. Their queue is `tasks/todo/`. The red-flag rules in
  `src/lib/rules` were built by hand on `backend/handoff`; bots extend them.
  Read their code before building on it, and don't edit their files unless the task needs it.
- A Claude Code orchestrator writes the bots' tasks, reviews their merges and builds the hardest car-side
  pieces itself, on `overnight`. Its plan and log are in [bots/orchestrator.md](bots/orchestrator.md).

## How to work here

- Hackathon pace: build the simplest thing that works for the demo. Avoid premature abstraction.
- Keep `main` runnable and demoable.
- Ask before adding a major dependency, framework, or paid service.
- Never hardcode or commit secrets. Put them in `.env` and list the variable names in `.env.example`.

## Commits and documentation

Follow the "Documentation rules: every commit" section of [README.md](README.md):

- Use the `<type>: <summary>` format with `What:`, `Why:`, and `Test:` lines.
- Update the related docs in the same commit as the code.
- Report testing honestly. Write "not tested" if it wasn't.
- Keep each commit to one logical change.
- Commit or push only when asked.

When the stack, commands, or structure change, update this file too.
