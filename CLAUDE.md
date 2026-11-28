# CLAUDE.md

Guidance for Claude Code in this repository.

## Project

Trade-in Truth: a read-only OBD-II car scanner web app for trade-in appraisals, run on an old Android phone.

- [PLAN.md](PLAN.md) is the source of truth for scope, behaviour and design. It is large; read only the sections you need.
- [AGENTS.md](AGENTS.md) has the rules that must never be broken and the code boundaries. They apply to you too.
- Stack: Next.js App Router, TypeScript strict, Tailwind, zod, SQLite with drizzle, Vitest, Playwright.
- Overnight loops are described in [bots/README.md](bots/README.md).

## Commands

`npm install`, `npm run dev`, `npm run check` (typecheck, lint, test), `npm run build`. `npm run test:e2e` is planned (PLAN.md §20.2) but has no Playwright config or tests yet.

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
