# BCHacks 2026

> **Trade-in Truth:** old phone, honest cars. A retired Android phone becomes a read-only inspection tool for used-car trade-ins.

## Overview

- **Problem:** dealers appraise paint, tires and glass but can't see mechanical faults, and customers can't see why an offer is low.
- **Solution:** scan the car with a BLE OBD-II adapter, flag hidden problems, rank likely repairs with AI, find parts, estimate the cost, and share a plain-English report.
- **Tech stack:** Next.js, TypeScript, Tailwind, SQLite, Claude API, Web Bluetooth (planned, see [PLAN.md](PLAN.md))
- **Event:** AFTERLIFE hackathon, "Give old tech a second life"
- **Demo:** _link to video or deployed app_
- **Status:** backend API working in demo mode (appraisals, scan storage, red flags and trade-in confidence, VIN and recalls, AI diagnosis, parts, estimate, parts order CSV, share links, signed scan reports); UI screens in progress

## Getting started

```bash
git clone https://github.com/WilliamT424/bchacks-2026.git
cd bchacks-2026
npm install
npm run dev      # start the app
npm run check    # typecheck, lint, test
```

In VS Code, open the folder (`code .`) and install the recommended extensions when asked: ESLint, Tailwind CSS IntelliSense, Vitest and Playwright.
The workspace settings in `.vscode/` use the project's TypeScript, fix lint on save and keep LF line endings on Windows.

If the project needs environment variables, list their names (never their values) in `.env.example`, then copy it to `.env`.

## Project structure

| Path | Contents |
|------|----------|
| `PLAN.md` | Full product and technical plan |
| `AGENTS.md` | Rules for coding agents |
| `DECISIONS.md` | Judgement calls and deviations from the plan |
| `GOALS.md` | What the overnight planners should work toward |
| `bots/` | Overnight agent loops ([setup guide](bots/README.md)) |
| `tasks/` | Bot task queue: `todo/`, `done/`, `failed/` |
| `tasks/frontend/` | UI backlog for the frontend developer (bots don't read it) |
| `kb/` | Trouble-code knowledge base and part taxonomy |
| `docs/` | Feature notes, e.g. [signed scan reports](docs/signed-report.md) |
| `scripts/` | Human-run tools, e.g. the live AI eval (`npm run eval:ai`) |
| `.claude/skills/` | Claude Code skills shared by the team (see Credits) |

## Documentation rules: every commit

Each commit should be understandable to a teammate (or a judge) who wasn't there when it was written.

### 1. Commit message format

```
<type>: <short summary, imperative, under 72 characters>

What: what changed
Why: the reason for the change
Test: how you checked it works (or "not tested")
```

| Type       | Use for                          |
|------------|----------------------------------|
| `feat`     | New feature                      |
| `fix`      | Bug fix                          |
| `docs`     | Documentation only               |
| `style`    | Formatting or visual polish      |
| `refactor` | Restructuring, same behaviour    |
| `test`     | Adding or changing tests         |
| `chore`    | Setup, dependencies, config      |

Example:

```
feat: add login form with email validation

What: new login page and client-side email check
Why: users need an account to save their data
Test: submitted valid and invalid emails locally
```

### 2. Update docs in the same commit

| If you changed...                | Also update...                  |
|----------------------------------|---------------------------------|
| Install or run steps             | Getting started                 |
| Environment variables            | `.env.example`                  |
| Folders or architecture          | Project structure               |
| Libraries, APIs, or services     | Tech stack and Credits          |
| Anything a user can see or do    | Overview                        |

Comment code only where the reason isn't obvious from reading it.

### 3. Before you commit

- [ ] One logical change per commit
- [ ] The app still runs
- [ ] No secrets, API keys, or `.env` files staged (check `git diff --staged`)
- [ ] Related docs updated

### Working as a team

- Pull before you start and before you push: `git pull --rebase`
- Use short-lived branches named like `feat/login` or `fix/crash-on-load`
- Keep `main` in a working, demoable state
- Don't force-push `main`

## Team

| Name | Role |
|------|------|
| _TBD_ | _TBD_ |

## Credits

_List third-party libraries, APIs, datasets, assets, and AI tools used. Hackathons often require this._

- [Anthropic Claude API](https://docs.claude.com) via `@anthropic-ai/sdk`: diagnosis and parts search (live mode)
- [NHTSA vPIC](https://vpic.nhtsa.dot.gov/api/) VIN decoding and [NHTSA recalls](https://api.nhtsa.gov/recalls/recallsByVehicle) API (live mode)
- SQLite via `better-sqlite3` and `drizzle-orm`; validation with `zod`
- Claude Code skills in `.claude/skills/`, copied unchanged:
  - `webapp-testing` from [anthropics/skills](https://github.com/anthropics/skills) (commit e4bb5d9, Apache-2.0, licence in the folder)
  - `vercel-react-best-practices` and `web-design-guidelines` from [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) (commit 5a37a63, MIT)
