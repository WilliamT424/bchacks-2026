# BCHacks 2026

> **Trust The Trade-in:** car scans anyone can verify. A retired Android phone becomes a read-only car scanner whose signed report a buyer can check. (Earlier names: Trade-in Truth, then Vouch from #109; the name lives in `src/lib/brand.ts`.)

## Overview

- **Problem:** dealers appraise paint, tires and glass but can't see mechanical faults, and customers can't see why an offer is low.
- **Solution:** scan the car with a BLE OBD-II adapter, flag hidden problems, rank likely repairs with AI, find parts, estimate the cost, and share a plain-English report.
- **Tech stack:** Next.js, TypeScript, Tailwind, SQLite, Claude API, Web Bluetooth (see [PLAN.md](PLAN.md))
- **Event:** AFTERLIFE hackathon, "Give old tech a second life"
- **Demo:** _link to video or deployed app_
- **Status:** backend API working in demo mode (appraisals, scan storage, red flags and trade-in confidence, VIN and recalls, AI diagnosis, parts, estimate, parts order CSV, share links, signed scan reports); demo flow works from the home demo button or new appraisal through scan, findings, diagnosis, estimate, parts order, customer report link, signed report QR code and verify page; verify links carry a preview card for chat apps; sellers can copy a listing summary; findings show the recall source and lookup time and cross-reference recall notices whose text mentions what a code read is about (a shared mention, not a cause); a PIN-protected kiosk mode for a service desk; before-and-after comparison of two signed scans of one car; condition photos can be added on findings and are checked on the verify page; a handover check lists what changed when a car is scanned again after signing (demo reports have a demo re-scan on the verify page); the VIN on the door label can be photographed (barcode, Chrome on Android) or typed and is compared with the car's computer; the signed report panel, verify page and customer report say the scan was read-only; Bluetooth scanning works on one real car (dropping and reconnecting tested against a fake adapter only); a Bluetooth scan that fails to upload is kept on the phone and offered again
- **Test drive:** from the findings screen, the Jetta and Civic demo cars play a scripted drive, show live alerts for coolant temperature and charging voltage while it records, and then show what it found, with an idle-and-rolling comparison of the same drive; real cars are not supported yet
- **AI chat:** "Ask about this car" on the findings and repairs screens opens a chat about that one scanned car, with starter questions built from the scan and answers that stream in; in demo mode the answers are saved examples and say so ([docs/ai.md](docs/ai.md#the-chat))

## Screenshots

From demo mode with Canadian settings. The cars, prices and diagnosis shown are demo data.

| Home | Findings | Likely repairs |
|---|---|---|
| <img src="docs/screenshots/home.png" width="240" alt="Home screen with New appraisal and Try the demo car"> | <img src="docs/screenshots/findings.png" width="240" alt="Findings: low trade-in confidence and a hidden fault still in memory"> | <img src="docs/screenshots/repairs.png" width="240" alt="Likely repairs for code P0420"> |
| **Estimate** | **Verified report** | **Before and after** |
| <img src="docs/screenshots/estimate.png" width="240" alt="Repair estimate with expected, low and high cost"> | <img src="docs/screenshots/verify.png" width="240" alt="Report check: verified, unchanged since the scan"> | <img src="docs/screenshots/repair-proof.png" width="240" alt="Comparison of two signed scans after a repair"> |

The preview card a chat app shows for a verify link:

<img src="docs/screenshots/link-card.png" width="480" alt="Link preview card with the vehicle, fault-code count, scan date and Signed scan badge">

## Getting started

You need Node.js 22 (LTS) and npm.

```bash
git clone https://github.com/WilliamT424/bchacks-2026.git
cd bchacks-2026
npm install
npm run dev        # start the app on http://localhost:3000 (API under /api)
npm run dev:ca     # same, trusting Windows' certificates (use it if live AI says SELF_SIGNED_CERT_IN_CHAIN)
npm run demo:prewarm  # with the app running and AI_MODE=live: warm the AI cache for the hero demo car
npm run check      # typecheck, lint, test (no network, no API key)
npm run test:e2e   # browser test of the demo path; first time only: npx playwright install chromium
npm run build      # production build; `npm start` serves it
npm run db:reset   # delete the local database ./data/app.db (the signing key stays)
```

In VS Code, open the folder (`code .`) and install the recommended extensions when asked: ESLint, Tailwind CSS IntelliSense, Vitest and Playwright.
The workspace settings in `.vscode/` use the project's TypeScript, fix lint on save and keep LF line endings on Windows.

### Demo mode (no API key, no car)

Out of the box the app runs in demo mode: `AI_MODE=mock` and `NET_MODE=mock` are the defaults, so diagnosis,
VIN decoding, recalls and parts come from fixtures marked as demo data. Seven demo cars are built in (the hero
`cleared-jetta`, `misfire-f150`, `lean-camry`, `clean-civic`, `incomplete-scan`, `failed-scan`, `repaired-jetta`); the frontend
gets them from `/api/demo/*` (see [docs/api.md](docs/api.md)). No `.env` file is needed. On first start the
server creates `./data/app.db` and a report signing key in `./data/report-signing-key.pem` (both gitignored).

### Environment variables

Copy `.env.example` to `.env.local` and change only what you need; Next.js loads `.env.local` and `.env`.
Never commit either file. The full list with defaults is in `.env.example` (PLAN.md §19). The ones you are most
likely to set:

| Variable | Default | What it does |
|---|---|---|
| `AI_MODE` | `mock` | `live` calls the Anthropic API for diagnosis and parts search (needs `ANTHROPIC_API_KEY`) |
| `NET_MODE` | `mock` | `live` uses the real NHTSA VIN and recall services (demo cars always use fixtures) |
| `ANTHROPIC_API_KEY` | (empty) | Your key, for `AI_MODE=live` and `npm run eval:ai` |
| `UNITS`, `CURRENCY`, `REGION` | `imperial`, `USD`, `US` | e.g. `metric`, `CAD`, `CA-BC` for a Canadian demo; `REGION` preselects the new-appraisal list |
| `APP_PIN` | (empty) | If set, dealer screens and routes need this PIN |
| `REPORT_SIGNING_KEY` | (generated) | ECDSA P-256 PKCS8 PEM for signed reports; keep it stable and secret |
| `DATABASE_PATH` | `./data/app.db` | SQLite file (`db:reset` only deletes the default path) |

For live AI, put this in `.env.local` and restart `npm run dev`:

```bash
AI_MODE=live
ANTHROPIC_API_KEY=your-key-here
```

`npm run eval:ai` runs the live diagnosis eval and `npm run chat:check` the live chat check with the same file (they
cost money; never in tests). How every AI feature works, costs and the Windows live-AI lessons: [docs/ai.md](docs/ai.md).

Web Bluetooth needs HTTPS on the phone, so reach the laptop through an HTTPS tunnel; share and report links
follow the address the phone used (the `x-forwarded-host` header).

### Kiosk mode (a phone left at the service desk)

1. Set `APP_PIN` on the server and restart it. Kiosk mode can't be switched on without a PIN.
2. On the phone, open Settings, enter the PIN under **Kiosk mode** and turn it on.
3. Leave the phone on its charger. It shows one **Start check-in** button; after a report is signed or a customer link
   is made, it returns there after 45 seconds (**More time** restarts the count), and Back no longer opens that
   appraisal.
4. To leave: **Staff**, enter the PIN, **Turn off kiosk mode**.

The screen dims after 2 minutes without a touch. It is kept on only while charging, in browsers that report charging
(Chrome on Android does). Kiosk mode hides screens on this device; it is not a locked-down device: use Android's app
pinning to keep people inside the browser. The staff sign-in lasts 12 hours, then check-in asks for the PIN again.

### Scanning a real car

1. Put `NET_MODE=live` in `.env.local`. In mock mode only the demo cars' VINs can be looked up.
2. Run `npm run build && npm start`.
3. Open the app in Chrome on the Android phone over HTTPS. To test without HTTPS, connect the phone by USB and run
   `adb reverse tcp:3000 tcp:3000`, then open `http://localhost:3000` on the phone.
4. Plug in the adapter, turn the ignition on, then New appraisal → Connect adapter → Choose adapter. Don't pair it in
   the phone's settings. The Innova 3210RS is reported to appear as "Dongle" and a number.

If the adapter connects but isn't recognised, add its Bluetooth service UUID to `OBD_BLE_EXTRA_SERVICES`.

### Backend docs for the frontend

- [docs/api.md](docs/api.md): every route, request and response, error codes, the PIN gate, the four verify states, curl examples
- [docs/scan-format.md](docs/scan-format.md): the `ScanResult` the phone sends and where each field comes from
- [docs/signed-report.md](docs/signed-report.md): what the signed scan report proves and what it doesn't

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
| `docs/` | [API reference](docs/api.md), [scan format](docs/scan-format.md), [signed scan reports](docs/signed-report.md), [AI features](docs/ai.md), [Devpost draft](docs/devpost.md), `screenshots/` |
| `scripts/` | Human-run tools: the live AI eval (`npm run eval:ai`), the live chat check (`npm run chat:check`), `db:reset` |
| `src/app/` | Pages and layouts (frontend); route handlers in `src/app/api`, shared helpers in `src/app/api/_lib` |
| `src/lib/rules/` | Red-flag rules, trade-in confidence and the copy deck (pure, runs in the browser too) |
| `src/lib/demo/` | Demo car scans (`scenarios/*.json`, demo data) for demo mode |
| `src/lib/errors/` | The error catalog: codes, HTTP statuses, messages and actions (pure) |
| `src/lib/report/` | Signed scan reports: payload, signing, verify states, browser check |
| `src/lib/{db,ai,enrich,parts}` | Server only: SQLite, AI diagnosis, VIN and recalls, parts finder |
| `src/lib/{estimate,order}` | Estimate, vehicle value estimate and parts-order math (pure) |
| `src/lib/{obd,sim,scan}` | OBD layer, mock car and scan orchestrator (bots); `scan/types.ts` is the ScanResult schema |
| `tests/` | Vitest unit and integration tests, fixtures and helpers |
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
- Next.js, React, Tailwind CSS, `lucide-react` icons, `qrcode`, the Inter and JetBrains Mono fonts (Fontsource)
- Tests with Vitest, Testing Library and Playwright
- AI tools used to build it: Claude Code, and local coding models run through Cline ([bots/README.md](bots/README.md))
- Claude Code skills in `.claude/skills/`, copied unchanged:
  - `webapp-testing` from [anthropics/skills](https://github.com/anthropics/skills) (commit e4bb5d9, Apache-2.0, licence in the folder)
  - `vercel-react-best-practices` and `web-design-guidelines` from [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills) (commit 5a37a63, MIT)
