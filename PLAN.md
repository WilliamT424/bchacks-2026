# Trust The Trade-in: Master Build Plan

> **Name:** Trust The Trade-in (renamed on 29 Nov 2026 from Vouch, which replaced the working name Trade-in Truth in issue #109)
> **Event:** AFTERLIFE hackathon ("Give old tech a second life"), plus the bonus prize for the best automotive software for consumer or dealer customers
> **Plan version:** 2.0 (29 Nov 2026): the signed-report direction. Version 1.0 (28 Nov) led with AI diagnosis.
> **Status:** This file is the single source of truth for *what* we build and *how it should behave and look*. Build order lives in `bots/orchestrator.md` (car side), GitHub issues and pull requests (UI and new work) and `docs/api.md` (the API contract, which wins over §18).

---

## What changed in v2 (read this first)

On 28 Nov the team changed direction. Free apps (RepairSolutions2, FIXD, BlueDriver) already read codes, explain them and link parts, and BlueDriver MAX and AppraisalPRO already sell dealer trade-in scans for a monthly fee. Doing more of the same won't win. So we lead with what they don't do:

> **"RepairSolutions2 helps you fix your own car. Trust The Trade-in helps two strangers trust the same car."**

1. **Build first: a scan report that can't be faked.** After a scan the server signs the report, tied to the VIN read from the car's own computer. A QR code opens a public page that says "Verified: unchanged since the scan on Nov 29". An edited copy fails. See §4, §6, §16.6 S10–S11 and `docs/signed-report.md`.
2. **If time: test-drive recorder.** The old phone rides along and turns the drive into plain findings ("never reached normal temperature", "P0420 came back at minute 9"). Logic in `src/lib/drive`.
3. **Stretch: before/after repair proof.** Compare two scans of the same car (`src/lib/compare`).
4. **Bonus: Canada-first.** CAD, kilometres, region `CA-BC`; Transport Canada recalls need an API key; French for the customer report only.

**What stays:** plug in, scan, red flags, with the cleared-codes reveal opening the demo; read-only, always. **What moves down:** AI diagnosis and the parts finder become support: plain-English explanations and what a problem does to the price.

**Where the truth lives now**

| Topic | Source of truth |
|---|---|
| API routes, fields, errors | `docs/api.md` (wins over §18) |
| Scan payload | `docs/scan-format.md` (with §10.2) |
| What a signature proves | `docs/signed-report.md` |
| Car-side build order and status | `bots/orchestrator.md` |
| UI build order | GitHub issues and pull requests; `docs/frontend-handoff.md` |
| Rules that must never be broken | §5 and `AGENTS.md` (unchanged) |

**Sections rewritten in v2:** §1, §2 (one row added), §4, §6, §7.3 (additions), §16.6 (S10–S12 added), §18 (pointer), §22, §23, §24 (rows added). Everything else, including the OBD layer (§8), mock car (§9), scan (§10), red flags (§11), AI (§13), parts (§14) and estimate (§15), still describes what is built.

---

## Table of contents

0. How to use this document
1. The pitch in one breath
2. What the judges must see
3. Users and jobs-to-be-done
4. Scope (P0 / P1 / P2 / out of scope)
5. Rules that must never be broken
6. End-to-end flow
7. Architecture, stack and repo layout
8. OBD-II layer specification
9. Mock ECU and demo scenarios
10. Scan orchestrator
11. Red-flag rules engine
12. Vehicle enrichment (VIN decode, recalls)
13. AI diagnosis engine
14. AI parts finder (the centerpiece)
15. Estimate and trade-in math
16. UI/UX specification
17. Data model and persistence
18. API routes
19. Configuration and environment variables
20. Testing strategy
21. Performance and reliability budgets
22. Milestones
23. Demo script and judge Q&A
24. Risks and mitigations
25. Morning hand-off checklist (for humans)
26. Glossary
Appendix A: DTC knowledge-base seed
Appendix B: Golden ELM327 transcripts
Appendix C: Example AI outputs
Appendix D: Sources for pitch facts

---

## 0. How to use this document

### For autonomous agents

1. Every loop iteration, read in this order: `AGENTS.md`, then `TASKS.md`, then the sections of this plan that your task references, then the last 40 lines of `PROGRESS.md`, then `DECISIONS.md`.
2. `TASKS.md` decides **what to do next**. This plan decides **how it must work and look**. If the two conflict, follow this plan for behavior and `TASKS.md` for order, and write the conflict down in `DECISIONS.md`.
3. Keywords: **MUST** = required for the task to count as done. **SHOULD** = do it unless it costs more than ~20% extra time; if you skip it, log why. **MAY** = optional polish.
4. Do **not** change the product scope. If something here is impossible, wrong or ambiguous, choose the smallest sensible interpretation, record it in `DECISIONS.md` (date, task ID, decision, reason) and keep going. Never stop and wait for a human.
5. Never delete or weaken a test to make the build pass. Fix the code, or mark the task BLOCKED (see `PROMPT.md`).
6. Keep the demo path working after every commit. A half-finished feature goes behind a flag. It does not break the main flow.

### For humans

- Pitch and judging: sections 1–2 and 23
- What it looks like: section 16
- How we know it works: section 20
- What to check in the morning: section 25

---

## 1. The pitch in one breath

> "Buying a used car means trusting a stranger. Dig the old phone out of your drawer and plug a $20 Bluetooth adapter into the car. In about a minute, Trust The Trade-in reads what the car's own computer remembers, including whether the warning codes were cleared recently, and signs the result. The buyer scans a QR code on their own phone and sees the report is exactly what the car said. Change one number and it fails. Old phone, second life. Old car, honest story."

### The demo moment (everything we build serves this)

A car sits on stage with **no warning light on**. We plug in, tap **Scan**, and a big card slides in:

> **Codes were cleared 9 miles ago.**
> The car still remembers a **catalytic converter efficiency fault (P0420)**. This memory can't be erased with a scan tool.

We tap **Sign report**. A judge scans the QR code with their own phone and sees **"Verified: unchanged since the scan on Nov 29."** Then we open an edited copy, with the odometer rolled back 40,000 km, and it shows **"Changed: this report was edited after signing."** About 90 seconds on stage.

### Why this fits the AFTERLIFE theme (say this out loud in the pitch)

1. **The scanner is an old phone.** Retired Android phones become dealer-grade inspection tools. That's e-waste turned into a tool.
2. **Old cars carry their own memory.** "Permanent" codes, reset counters and readiness monitors are data that has been sitting unused in every car for 15+ years. We give it a second life by turning it into trust between strangers.
3. **Cars that would otherwise be scrapped or underpriced get an honest valuation.** The repair is known, the parts are found, and the car gets its own afterlife with a new owner.

---

## 2. What the judges must see

| Judge question | Where we answer it | What MUST be true |
|---|---|---|
| Does it fit the theme? | Pitch, Settings "Device" card, scan screen | The app visibly runs on an old phone and says so ("Running on a 2018 Pixel 3, second life since tonight"). |
| Is it real? | Live scan of a real car (demo mode only if no car is available) | Real adapter, real Web Bluetooth, real parsing. Demo mode exists only as a fallback. |
| Is it useful for **dealers**? | Appraisal → recon estimate → parts order CSV | A dealer can hand the parts list straight to a parts counter. |
| Is it useful for **consumers**? | Customer share link | A non-technical person understands what's wrong, why it affects the value, and what it costs. |
| Can a stranger trust the report? | Signed report, QR code, verify page on the judge's own phone | The signature checks in the buyer's browser, an edited copy fails, and we say plainly what a signature does not prove (§23.2). |
| Is the AI responsible? | Likelihood badges, "how to confirm", cited sources | No fake certainty, no invented part numbers, sources and timestamps visible. |
| Is there business value? | Pitch slide with numbers (Appendix D) | Dealers lose money on bad recon estimates, and we close that gap at appraisal time. |
| Is it polished? | Every screen | Mobile-first, fast, no dead ends, consistent design. |

---

## 3. Users and jobs-to-be-done

### Personas

- **Dana, used-car appraiser** at a franchise dealership. She appraises 10–25 trade-ins a day, standing outside next to the car with a phone in her hand. She currently checks tires, paint and glass and takes a short test drive. She has **no view of mechanical faults**, so recon surprises eat her margin.
  - *Job:* "When I appraise a trade-in, I want to know about hidden mechanical problems and what they'll cost to fix, so I can make a confident offer and not get burned in recon."
- **Marco, parts counter / service advisor.** When a trade-in needs work, he gets a vague note like "check engine light, P0420".
  - *Job:* "When a car comes into recon, I want an exact list of parts with part numbers and quantities, so I can order once, correctly, today."
- **Priya, car owner trading in or selling.** She got an offer and doesn't understand why it's lower than the online estimate.
  - *Job:* "When a dealer gives me an offer, I want to see what they found and what it costs to fix, so I can trust the number or fix it myself first."
- **(Secondary) Sam, used-car buyer** at an independent lot. He wants a second opinion before buying.

### Principles that come from these users

1. **One-handed, outdoor, in a hurry.** Big tap targets, high contrast, results in under 90 seconds.
2. **Two audiences, one truth.** The dealer and the customer see the same findings. Only the dealer sees the offer math.
3. **Actionable, not academic.** Every finding ends with "what to do" and "what it costs".

---

## 4. Scope

### P0 – MVP (must exist for the demo)

1. Read-only scan from a BLE ELM327 adapter in Chrome on Android (Web Bluetooth), and **demo mode** with mock car scenarios (identical UI, no hardware).
2. The scan data of v1 §4: VIN, MIL, readiness monitors, stored, pending and permanent DTCs, distance, warm-ups and time since codes were cleared, distance with the MIL on, freeze frame, battery voltage, a few live values, odometer if supported.
3. Red-flag rules (§11), led by "codes recently cleared / permanent code present", with trade-in confidence and neutral copy.
4. **Signed scan report:**
   - ECDSA P-256 signature over the canonical scan payload, tied to the VIN read from the car (Mode 09).
   - Stored with a stable report id; the QR code opens `/verify/<reportId>`.
   - The public key is published at `/api/report-key`.
5. **Verify page** (public, light theme) with exactly four states: verified, modified, not found, unable to verify. The check runs in the buyer's own browser and on the server.
6. **"Check a copy" page:** upload or paste a report file; an edited copy fails. Demo examples come from `/api/demo/report-examples`.
7. VIN decode and recalls (NHTSA vPIC and recalls), with mock fallbacks.
8. "Running on a {phone model}" device card. It's part of the theme pitch.
9. Appraisal history in SQLite.
10. Loading, empty, error, partial and offline states on every P0 screen, with error text from `src/lib/errors/catalog.ts`.
11. Tests per §20. The demo-mode flow from demo car to verified report always works.

### P1 – Support (cut these first if time runs short)

1. AI diagnosis as support: plain-English explanation per code, likely causes, and what it does to the price (§13).
2. Parts finder, recon estimate with suggested trade-in offer, parts order CSV (§14, §15). Backend built; UI not started.
3. Customer share link `/r/[token]` (S8).
4. **Test-drive recorder** (idea 2): the phone polls PIDs and codes during a drive, and `src/lib/drive` turns them into findings. Two scripted demo drives exist.
5. Canada-first: CAD, metric, `REGION=CA-BC` (backend done); Transport Canada recalls (needs an API key).
6. PWA install (manifest, icons, offline shell for demo mode), Settings page.

### P2 – Stretch (only after everything above is green)

1. **Before/after repair proof** (idea 3): compare two scans of the same VIN ("P0420 gone, all self-tests passed").
2. French customer report.
3. Server re-derives the red flags from the raw adapter responses (`rawLog`), so a phone can't simply send made-up decoded data.
4. From v1: odometer photo check, EV battery health (cited PIDs only), non-CAN protocols, spoken summary.

Dropped in v2: the eBay parts provider and the WebSocket emulator bridge, both unless someone needs them.

### Out of scope (do not build)

- Anything that **writes** to the car: clearing codes, coding, adaptations, actuator tests.
- Manufacturer-specific enhanced diagnostics (except P2 #2).
- Real DMS integration, payments, real parts ordering or checkout.
- User accounts. A single shared workspace is fine. An optional `APP_PIN` gates the dealer pages.
- iOS Bluetooth support. Safari has no Web Bluetooth, so iOS users get demo mode plus an explanation.

---

## 5. Rules that must never be broken

1. **Read-only, enforced in code.** The OBD layer MUST only send commands on the allowlist in §8.3. Anything else throws `ForbiddenCommandError` *before* bytes leave the app. Mode `04` (clear DTCs) MUST be impossible to send, and a unit test MUST prove it.
2. **Honest AI.**
   - A trouble code is a *symptom*, not a diagnosis. Every cause has a likelihood and a "how to confirm" step.
   - Part numbers, prices and URLs MUST come from either (a) the mock catalog or (b) a source URL that actually appeared in the search results for that request (verified in code, §14.6). Otherwise they are labelled **"unverified"** or dropped.
   - Every price shows the source and retrieval time.
3. **Neutral language about cleared codes.** A battery replacement or disconnect also resets these counters. Copy MUST NOT accuse anyone. Example: "Codes were cleared or the battery was disconnected recently, so some self-checks haven't finished yet."
4. **Privacy.** Customer names are never sent to AI providers. Only vehicle data is sent. Share tokens are ≥128-bit random, expire after 30 days and can be revoked. No customer phone or email is stored in the MVP.
5. **Tests never touch the network.** The test setup stubs `fetch` and throws on any unmocked call. `AI_MODE=mock` and `NET_MODE=mock` are forced in tests.
6. **No secrets in git.** Use `.env.local` (gitignored). `.env.example` documents every variable.
7. **Keep main demo-able.** `npm run check` stays green after every commit. The demo-mode flow from start to customer report always works.
8. **Accessible.** Severity is never shown by color alone (icon + text + color). Contrast meets WCAG AA.

---

## 6. End-to-end flow (happy path)

1. **Home (Appraisals):** Dana taps **New appraisal**.
2. **New appraisal:** she enters the odometer from the dash (required) and ticks "Customer agrees to a read-only diagnostic scan". Customer first name and base value are optional.
3. **Connect:** **Connect adapter** opens Chrome's Bluetooth picker. Or **Use demo car**, then she picks a scenario.
4. **Scan (≈30–60 s):** an animated step list, then the result is saved to the server.
5. **Findings:** **red flags first** (the cleared-codes reveal), the trade-in confidence badge with its "why", then codes, self-tests, live data and recalls.
6. **Sign report:** the server signs the scan and returns a report id. The screen shows a QR code and a copyable link to `/verify/<reportId>`.
7. **Verify (the buyer's own phone):** the page checks the signature in the browser and on the server, shows one of the four states, then the report: VIN from the car, scan time, odometer, codes, self-tests, reset evidence, red flags.
8. **Optional test drive (P1):** the phone stays plugged in; findings from the drive are added.
9. **Support (P1):** diagnosis, estimate, parts order, customer share link.
10. The appraisal is saved and appears in history.

**Error branches that MUST be handled gracefully:** no Web Bluetooth (iOS or desktop Firefox), user cancels the picker, adapter not found, adapter connects but the car doesn't answer (ignition off), disconnect mid-scan, non-CAN protocol, VIN unreadable (user can type it), vPIC/recalls/AI/parts offline (cached or mock fallback with a visible notice), no codes at all (celebrate a clean car).

---

## 7. Architecture, stack and repo layout

### 7.1 Big picture

```
 ┌────────────── Old Android phone (Chrome) ──────────────┐
 │  Next.js client UI (React, PWA)                         │
 │   ├─ lib/obd       ELM327 session + parsers             │──BLE──▶ [ELM327 BLE adapter] ──OBD-II──▶ Car
 │   │   └─ transports: WebBluetooth | Mock | WebSocket(dev)│
 │   ├─ lib/scan      scan orchestrator → ScanResult       │
 │   └─ lib/rules     red flags (pure functions)           │
 └───────────────────────────┬─────────────────────────────┘
                             │ HTTPS (tunnel or hosted)
 ┌───────────────────────────▼─────────────────────────────┐
 │  Next.js server (route handlers)                         │
 │   ├─ /api/vin, /api/recalls ──▶ NHTSA vPIC / recalls API │
 │   ├─ /api/diagnose ──▶ Claude (Anthropic API)            │
 │   ├─ /api/parts ──▶ Mock catalog | Claude+web search |   │
 │   │                  eBay Browse API (P1)                │
 │   ├─ /api/appraisals, /r/[token] (customer report)       │
 │   └─ SQLite (appraisals, share tokens, AI + parts cache) │
 └──────────────────────────────────────────────────────────┘
```

The **scan runs in the browser**, because the phone talks to the adapter. The browser then POSTs the `ScanResult` to the server. Everything that needs secrets (AI, eBay) runs on the server.

### 7.2 Stack (use these unless they're impossible; log any deviation)

| Concern | Choice | Why |
|---|---|---|
| Framework | Current stable **Next.js** (App Router) + React + **TypeScript strict** | Server routes and UI in one repo; agents know it well |
| Styling | **Tailwind CSS** + CSS variables for design tokens | Fast and consistent |
| Validation | **zod** (use its built-in JSON-Schema export if available, else `zod-to-json-schema`) | One schema for runtime validation and AI tool schemas |
| AI | **@anthropic-ai/sdk** | Claude for diagnosis and parts search |
| DB | **SQLite** via `better-sqlite3` + **drizzle-orm** | Zero-ops, file-based |
| Unit/integration tests | **Vitest** (+ `@testing-library/react` for components) | Fast |
| E2E | **Playwright** + `@axe-core/playwright` | Mobile viewport, a11y checks, screenshots |
| QR | `qrcode` npm package | Share link QR |
| Fonts | `@fontsource/silkscreen` (pixel accent), `@fontsource-variable/inter` (UI), `@fontsource/jetbrains-mono` (codes) | Self-hosted, works offline |
| Icons | `lucide-react` | Clean, consistent |

No component library is required. Hand-build a small set of components (§16.5).

### 7.3 Repo layout

```
trade-in-truth/
├─ AGENTS.md  PLAN.md  TASKS.md  PROMPT.md  PROGRESS.md  DECISIONS.md  BLOCKED.md  run_loop.sh
├─ .env.example  package.json  tsconfig.json  next.config.*  playwright.config.ts  vitest.config.ts
├─ kb/
│  ├─ dtc.json                 # code → generic description, system, common causes, default severity
│  ├─ part-taxonomy.json       # canonical part types, synonyms, search keywords
│  └─ labor-defaults.json      # fallback labor-hour ranges per part type
├─ src/
│  ├─ app/
│  │  ├─ page.tsx                          # Appraisals list (home)
│  │  ├─ appraisal/new/page.tsx
│  │  ├─ appraisal/[id]/connect/page.tsx
│  │  ├─ appraisal/[id]/scan/page.tsx
│  │  ├─ appraisal/[id]/findings/page.tsx
│  │  ├─ appraisal/[id]/diagnosis/page.tsx
│  │  ├─ appraisal/[id]/estimate/page.tsx
│  │  ├─ appraisal/[id]/order/page.tsx
│  │  ├─ appraisal/[id]/share/page.tsx      # step 6: customer link and QR code
│  │  ├─ r/[token]/page.tsx                # customer report (public, light theme)
│  │  ├─ settings/page.tsx
│  │  └─ api/ (vin, recalls, diagnose, parts, appraisals, share, order.csv)
│  ├─ lib/
│  │  ├─ obd/        transport.ts elm327.ts guard.ts isotp.ts parse.ts pids.ts dtc.ts monitors.ts vin.ts errors.ts
│  │  │   └─ transports/ mock.ts webbluetooth.ts websocket.ts
│  │  ├─ sim/        scenario.ts mockEcu.ts scenarios/*.json
│  │  ├─ scan/       orchestrator.ts types.ts
│  │  ├─ rules/      redflags.ts confidence.ts copy.ts
│  │  ├─ enrich/     vpic.ts recalls.ts            (server-only)
│  │  ├─ ai/         client.ts diagnose.ts schemas.ts prompts/*.md fixtures/   (server-only)
│  │  ├─ parts/      types.ts taxonomy.ts resolver.ts rank.ts cache.ts verifyUrls.ts
│  │  │   └─ providers/ mock.ts claudeWeb.ts ebay.ts
│  │  ├─ estimate/   estimate.ts
│  │  ├─ order/      order.ts csv.ts
│  │  ├─ db/         schema.ts client.ts
│  │  ├─ units.ts  money.ts  config.ts
│  ├─ components/   (design-system components, §16.5)
│  └─ styles/       tokens.css globals.css
├─ tests/
│  ├─ unit/  integration/  e2e/
│  ├─ fixtures/raw/*.txt        # golden ELM327 transcripts (Appendix B)
│  └─ setup.ts                  # network stub, env forcing
├─ scripts/
│  ├─ eval-ai.ts               # LIVE AI eval, human-run only
│  ├─ record-ai-fixtures.ts    # LIVE, human-run only
│  ├─ prewarm-demo.ts          # fill caches for demo vehicles
│  ├─ emulator-bridge.ts       # P1: TCP ELM327-emulator ⇄ WebSocket
│  └─ screenshots.ts           # Playwright screenshots → artifacts/screenshots
└─ artifacts/screenshots/      # gitignored except .gitkeep
```

**v2 additions to the layout:**
- `src/app/verify/[reportId]/page.tsx`: public verify page (S10).
- `src/lib/report/`: canonical payload, signing, browser verification (server signs; `verifyBrowser.ts` and `status.ts` are client-safe).
- `src/lib/demo/`: demo scan scenarios.
- `src/lib/errors/catalog.ts`: every error code with a neutral message and action, client-safe.
- `src/lib/drive/`: test-drive recorder and analysis.
- `src/lib/compare/`: scan comparison (P2).
- `src/app/api/demo/**`: public demo routes.
- `docs/`: API, scan format, signed report, frontend handoff.

**Boundary rule:** `lib/obd`, `lib/sim`, `lib/scan`, `lib/rules`, `lib/estimate`, `lib/order`, `lib/units`, `lib/money` are **isomorphic pure TypeScript**: no React, no Node-only APIs, no DOM (the `webbluetooth` transport is the only DOM exception). `lib/ai`, `lib/enrich`, `lib/parts/providers`, `lib/db` start with `import 'server-only'`.

---

## 8. OBD-II layer specification

### 8.1 Transport interface

```ts
export interface ObdTransport {
  readonly kind: 'webbluetooth' | 'mock' | 'websocket';
  connect(): Promise<void>;
  write(ascii: string): Promise<void>;                 // session appends '\r'
  onData(cb: (chunk: string) => void): () => void;     // returns unsubscribe
  onDisconnect(cb: (reason: string) => void): () => void;
  disconnect(): Promise<void>;
  isConnected(): boolean;
}
```

### 8.2 `Elm327Session`

- `send(cmd: string, opts?: { timeoutMs?: number }): Promise<string>` returns the raw response text, *without* the `>` prompt.
- **Serial queue:** only one command in flight. Later calls wait their turn.
- **Response framing:** accumulate chunks until the `>` prompt appears. BLE notifications arrive in fragments of about 20 bytes, so never assume one chunk = one response.
- **Normalization:** convert `\r\n` / `\r` to `\n`; trim; remove an echoed command line if echo is still on; remove the `SEARCHING...` and `BUS INIT: ...` lines (but record that they happened).
- **Error taxonomy** (`errors.ts`). Each error MUST be a typed class with a user-facing message key:

| Raw text / condition | Error | User message (dealer) |
|---|---|---|
| `NO DATA` | `NoDataError` (soft) | (silently "not supported") |
| `UNABLE TO CONNECT` | `CarNotRespondingError` | "The car isn't answering. Turn the ignition ON (engine running is best) and try again." |
| `CAN ERROR`, `BUS ERROR`, `BUS INIT: ...ERROR` | `BusError` | "The adapter can't talk to this car's network. Re-seat the adapter and retry." |
| `BUFFER FULL` | `BufferFullError` | retry once, then BusError |
| `STOPPED` | `StoppedError` | retry once |
| `?` | `UnknownCommandError` | (tolerate for optional AT commands) |
| `7F xx yy` negative response | `NegativeResponseError(service, nrc)` | (treat as not supported) |
| no `>` before timeout | `TimeoutError` | "The adapter stopped responding." |
| transport disconnect | `DisconnectedError` | "Bluetooth connection lost. Keep the phone close to the car and reconnect." |
| attempted non-allowlisted command | `ForbiddenCommandError` | (developer error; must never reach users) |

### 8.3 Command allowlist (`guard.ts`)

Only these may be sent. Match case-insensitively after trimming.

```
AT commands:  ATZ  ATE0  ATL0  ATS1  ATS0  ATH1  ATH0  ATSP0  ATAT1  ATAT2  ATDPN  ATDP  ATRV  ATI  AT@1  ATCAF1  ATST[0-9A-F]{2}
Mode 01:      ^01[0-9A-F]{2}$          (current data, single PID only)
Mode 02:      ^02[0-9A-F]{2}00$        (freeze frame #0)
Mode 03:      ^03$                      (stored DTCs)
Mode 07:      ^07$                      (pending DTCs)
Mode 0A:      ^0A$                      (permanent DTCs)
Mode 09:      ^09(00|02|0A)$            (supported info, VIN, ECU name)
```

Anything else, **including `04`**, throws `ForbiddenCommandError`. Tests MUST cover: `04`, ` 04 `, `04\r`, `0400`, `ATMA` (monitor-all floods the buffer), `ATPP...`, `22F190`, `3E00`, `1001`, `2E...`, empty string.

### 8.4 Initialization sequence

| # | Send | Expect | Timeout | On failure |
|---|---|---|---|---|
| 1 | `ATZ` | contains `ELM327` → store version string | 3000 ms | `AdapterNotFoundError` |
| 2 | `ATE0` | `OK` | 1000 | retry once |
| 3 | `ATL0` | `OK` | 1000 | ignore |
| 4 | `ATS1` | `OK` (spaces on; the parser expects spaces) | 1000 | parser MUST still handle no-space output |
| 5 | `ATH1` | `OK` (headers on; needed for multi-ECU + ISO-TP parsing) | 1000 | fatal |
| 6 | `ATSP0` | `OK` (auto protocol) | 1000 | fatal |
| 7 | `ATAT1` | `OK` | 1000 | tolerate `?` |
| 8 | `0100` | may print `SEARCHING...` then data | 10000 | `UNABLE TO CONNECT` → `CarNotRespondingError` |
| 9 | `ATDPN` | e.g. `A6` (`A` = auto; digit = protocol) | 1000 | — |
| 10 | `ATRV` | e.g. `14.1V` → number | 1000 | voltage = null |

**Protocol handling:** protocols `6`, `7`, `8`, `9` are ISO 15765-4 CAN (11-bit/500k, 29-bit/500k, 11-bit/250k, 29-bit/250k) and are fully supported in P0. Any other protocol → show "Older car protocol detected: limited support" and stop the scan with a clear message (P2 adds legacy parsing). In the US, every vehicle from model year 2008 onward uses CAN for OBD-II.

### 8.5 Response parsing (CAN, headers on)

Example single-frame line: `7E8 06 41 00 BE 3F A8 13`

Algorithm (`isotp.ts` + `parse.ts`):

1. Split into lines and drop empty lines and status lines (`SEARCHING...`, `OK`, `BUS INIT`).
2. If the line is a known error string, throw the mapped error (§8.2).
3. Tokenize. With spaces off, split hex into pairs after the header.
4. **Header:** 11-bit → first token, 3 hex chars (`7E8`). 29-bit (protocol 7/9) → first 4 tokens (`18 DA F1 10`), joined as `18DAF110`.
5. **PCI byte** (first data byte):
   - high nibble `0` → **single frame**, length = low nibble.
   - high nibble `1` → **first frame**, length = `(low nibble << 8) | next byte`. The payload starts after the 2 PCI bytes.
   - high nibble `2` → **consecutive frame**, sequence = low nibble (wraps 0–F). Append bytes in order.
6. Reassemble **per ECU header**. Truncate to the declared length; trailing bytes are padding (often `00`, `AA` or `55`).
7. Output: `Map<ecuId, Uint8Array>`.
8. Validate: `payload[0] === requestMode + 0x40`. For modes 01/02/09, `payload[1] === pid`. `payload[0] === 0x7F` → `NegativeResponseError`.
9. When several ECUs answer (e.g., `7E8` engine, `7E9` transmission), keep all of them. Merge rules per data type:
   - DTCs: union, tagged with ECU.
   - MIL: true if any ECU says so.
   - Readiness: from the engine ECU (`7E8`, or the first responder on 29-bit).
   - Other PIDs: from the first ECU that returns valid data.

### 8.6 PID decoders (`pids.ts`)

All decoders take the data bytes A, B, C, D (after mode and PID) and MUST have unit tests including the boundary values (0x00, 0xFF).

| PID | Name | Bytes | Formula | Unit |
|---|---|---|---|---|
| 00, 20, 40, 60, 80, A0 | Supported PIDs [next 32] | 4 | Bitmask. Bit 7 of A = PID base+1 … bit 0 of D = PID base+0x20 (which also means "next range supported") | set |
| 01 | Monitor status since DTCs cleared | 4 | See §8.8 | struct |
| 04 | Calculated engine load | 1 | `A*100/255` | % |
| 05 | Engine coolant temperature | 1 | `A-40` | °C |
| 0C | Engine RPM | 2 | `(256A+B)/4` | rpm |
| 0D | Vehicle speed | 1 | `A` | km/h |
| 1C | OBD standard | 1 | lookup (store raw + label for 1–13 at least) | enum |
| 1F | Run time since engine start | 2 | `256A+B` | s |
| 21 | Distance traveled with MIL on | 2 | `256A+B` | km |
| 2F | Fuel tank level | 1 | `A*100/255` | % |
| 30 | Warm-ups since codes cleared | 1 | `A` (caps at 255) | count |
| 31 | Distance traveled since codes cleared | 2 | `256A+B` (caps at 65535) | km |
| 42 | Control module voltage | 2 | `(256A+B)/1000` | V |
| 4D | Time run with MIL on | 2 | `256A+B` | min |
| 4E | Time since trouble codes cleared | 2 | `256A+B` | min |
| A6 | Odometer (newer vehicles only) | 4 | `(A·2²⁴ + B·2¹⁶ + C·2⁸ + D)/10` | km |

**Supported-PID discovery:** query `0100`. While bit 0 of D says the next range is supported, query `0120`, `0140`, `0160`, `0180` and `01A0`. Only request PIDs that are supported. Mark everything else as `unsupported`, never as an error.

**Caps matter:** if PID 30 = 255 or PID 31 = 65535, show "255+" / "65,535+ km". These are saturation values, not exact numbers.

### 8.7 DTC decoding (`dtc.ts`)

Two bytes → five characters.

- Bits 15–14 of byte 1: `00`=P, `01`=C, `10`=B, `11`=U
- Bits 13–12: first digit 0–3
- Bits 11–8: second character (hex)
- Byte 2: last two characters (hex)

Examples (MUST be unit tests): `04 20` → P0420, `03 01` → P0301, `01 71` → P0171, `04 42` → P0442, `C1 00` → U0100, `00 00` → (no code, skip).

**Response layout on CAN:** for modes `03`/`07`/`0A`, payload[0] = `0x43`/`0x47`/`0x4A`, payload[1] = **number of DTCs**, followed by pairs. Skip `00 00` pairs. Deduplicate per ECU.

Each `Dtc` object: `{ code, kind: 'stored'|'pending'|'permanent', ecu, system: 'powertrain'|'chassis'|'body'|'network', generic: boolean }`.

**Generic vs manufacturer-specific:** generic = second character is `0` (any letter), **or** the code is `P2xxx` or `P34xx`–`P39xx`, **or** it starts with `B3`, `C3` or `U3`. Everything else (e.g., `P1xxx`, `P30xx`–`P33xx`, `B1`/`B2`, `C1`/`C2`, `U1`/`U2`) is manufacturer-specific and gets a "Manufacturer-specific code" label. The AI may still explain it, but marks it unverified.

### 8.8 Monitor status (PID 01) decoding (`monitors.ts`)

- **Byte A:** bit 7 = MIL on; bits 0–6 = number of confirmed emissions-related DTCs.
- **Byte B:** bit 3 = ignition type (0 = spark, 1 = compression/diesel). Continuous monitors: *available* bits 0 (misfire), 1 (fuel system), 2 (components). *Incomplete* bits 4 (misfire), 5 (fuel system), 6 (components). A set incomplete bit means **not ready**.
- **Bytes C (available) and D (incomplete)** for spark ignition:

| Bit | Monitor |
|---|---|
| 0 | Catalyst |
| 1 | Heated catalyst |
| 2 | Evaporative system (EVAP) |
| 3 | Secondary air system |
| 4 | A/C refrigerant (reserved on newer vehicles) |
| 5 | Oxygen sensor |
| 6 | Oxygen sensor heater |
| 7 | EGR and/or VVT system |

- **Compression ignition (diesel), P1:** bit 0 NMHC catalyst, bit 1 NOx/SCR, bit 3 boost pressure, bit 5 exhaust gas sensor, bit 6 PM filter, bit 7 EGR/VVT (bits 2 and 4 reserved).

Output per monitor: `'unsupported' | 'complete' | 'incomplete'`. Mark each as `continuous: boolean` (misfire, fuel and components are continuous).

**Context for the copy:** many US emissions inspection programs allow one incomplete non-continuous monitor for model year 2001+ vehicles. We use "2 or more incomplete" as a red flag (§11).

### 8.9 VIN (`vin.ts`)

- Request `0902`. The payload is `49 02 01` followed by 17 ASCII bytes (multi-frame on CAN; see Appendix B).
- Validate: 17 characters, charset `[A-HJ-NPR-Z0-9]` (no I, O or Q).
- **Check digit** (position 9), North American algorithm:
  - Transliterate letters: A=1 B=2 C=3 D=4 E=5 F=6 G=7 H=8 J=1 K=2 L=3 M=4 N=5 P=7 R=9 S=2 T=3 U=4 V=5 W=6 X=7 Y=8 Z=9.
  - Weights: `8 7 6 5 4 3 2 10 0 9 8 7 6 5 4 3 2`.
  - Sum mod 11; a result of 10 → `X`.
  - Store `checkDigitValid: boolean`, but **don't reject** a VIN that fails. European VINs don't require a check digit. Show a small "VIN check digit doesn't match (normal for some non-US cars)" note instead.
- If the VIN can't be read: let the user type or paste it (with the same validation).

### 8.10 Timeouts and retries

| Command type | Timeout | Retries |
|---|---|---|
| `ATZ` | 3000 ms | 1 |
| Other AT | 1000 ms | 1 |
| First OBD request (`0100`) | 10000 ms | 0 (show error) |
| Mode 01/02 PIDs | 2000 ms | 1 |
| Modes 03/07/0A | 3000 ms | 1 |
| `0902` | 3000 ms | 1 |

The whole scan has a 90 s hard ceiling. Show partial results with a "scan incomplete" notice if it's hit.

### 8.11 Web Bluetooth transport (`transports/webbluetooth.ts`)

- Requirements: secure context (HTTPS or `localhost`), Chrome/Edge (Android, desktop), and a **user gesture** to call `navigator.bluetooth.requestDevice`.
- Feature-detect `navigator.bluetooth`. If it's missing, route to the "Unsupported browser" screen (§16.6, S2b), which offers demo mode.
- Request:
  ```ts
  navigator.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: [0xFFF0, 0xFFE0, 0x18F0], // common BLE ELM327 service UUIDs; extendable via config
  })
  ```
- After `gatt.connect()`, try each candidate service. On the first one found, list its characteristics. Pick:
  - **notify char:** `properties.notify || properties.indicate`
  - **write char:** `properties.writeWithoutResponse || properties.write`

  Some adapters use one characteristic for both (often `FFE1` under `FFE0`). Others split them (often `FFF1` notify / `FFF2` write under `FFF0`, or `2AF0` / `2AF1` under `18F0`). **Discover by properties. Don't hard-code characteristic IDs.**
- `startNotifications()`. Decode with `TextDecoder('ascii')`. Write with `writeValueWithoutResponse` if available, else `writeValue`. Chunk writes to ≤20 bytes.
- Listen for `gattserverdisconnected` → emit `onDisconnect`.
- Allow extra service UUIDs through config (`OBD_BLE_EXTRA_SERVICES`, comma-separated, 16-bit hex or 128-bit) so a human can add their adapter's UUID without a code change.
- **Hardware note for humans:** buy a **BLE (Bluetooth 4.0+)** ELM327 adapter. Classic-Bluetooth-only (SPP) adapters will **not** work with Web Bluetooth.

### 8.12 WebSocket transport (dev, P1)

`scripts/emulator-bridge.ts` connects to the open-source **ELM327-emulator** (Python, run in TCP mode; see its README for flags) and relays bytes over `ws://localhost:35001`. `transports/websocket.ts` speaks to that bridge. This lets developers exercise a realistic ELM327 implementation. The emulator's license is CC-BY-NC-SA, so use it only as an external dev tool and never vendor its code into this repo.

---

## 9. Mock ECU and demo scenarios

### 9.1 Design

Scenarios are **semantic** JSON (vehicle state, not raw bytes). `MockEcu` **encodes** that state into exact ELM327 text (headers on, spaces on, ISO-TP multi-frame where needed). `MockTransport` feeds that text back in fragments of 1–20 characters with configurable latency, which simulates BLE fragmentation.

This guarantees **consistency**: if a PID isn't in the supported bitmask, the mock answers `NO DATA`. And it enables **round-trip tests**: `decode(encode(state)) === state`.

```ts
type MonitorName = 'catalyst'|'heatedCatalyst'|'evap'|'secondaryAir'|'acRefrigerant'|'o2Sensor'|'o2Heater'|'egrVvt'
                 | 'misfire'|'fuelSystem'|'components';
type MonitorState = 'unsupported'|'complete'|'incomplete';

type Scenario = {
  id: string; title: string; description: string; hero?: boolean;
  adapter: { version: string; protocol: '6'|'7'|'8'|'9'; voltage: number;
             behavior?: { failInit?: 'UNABLE_TO_CONNECT'|'NO_ADAPTER'; disconnectAfterCommands?: number;
                          latencyMs?: [number, number]; fragment?: boolean } };
  vehicle: { vin: string | null; userOdometerKm: number; engineRunning: boolean };
  ecus: Array<{
    id: string;                                // '7E8', '7E9'
    supportedPids: string[];                    // e.g. ['01','05','0C','0D','1C','21','30','31','42','4D','4E']
    supportsPermanent: boolean;                 // false → answers 7F 0A 11
    mil: boolean; ignition: 'spark'|'compression';
    stored: string[]; pending: string[]; permanent: string[];
    monitors: Record<MonitorName, MonitorState>;
    values: Partial<{ loadPct: number; coolantC: number; rpm: number; speedKph: number; runtimeS: number;
                      fuelPct: number; moduleV: number; odometerKm: number;
                      milDistanceKm: number; milMinutes: number;
                      clearedDistanceKm: number; clearedWarmups: number; clearedMinutes: number }>;
    freezeFrame?: { dtc: string; rpm: number; coolantC: number; speedKph: number; loadPct: number };
  }>;
  fixtures: { vpic: string; recalls: string; diagnosis: string; parts: string };  // fixture file ids
};
```

### 9.2 The scenarios (MUST exist with exactly these facts)

All VINs below are **synthetic**. They have valid check digits but aren't real cars. In mock mode, the VIN decode comes from fixtures, not from vPIC.

| id | Vehicle | Story | Key facts |
|---|---|---|---|
| `cleared-jetta` **(HERO)** | 2014 Volkswagen Jetta 1.8T, VIN `3VWD17AJ9EM359623`, user odometer 112,400 mi (180,890 km) | Looks perfect. Codes were cleared 9 miles ago. Permanent P0420. | MIL off; stored none; pending none; **permanent P0420**; monitors: catalyst **incomplete**, EVAP **incomplete**, O2 sensor **incomplete**, O2 heater complete, misfire/fuel/components complete, others unsupported; cleared 15 km / 2 warm-ups / 25 min; MIL distance 0; engine running; coolant 83 °C; 680 rpm; module 14.09 V; ATRV 14.1 V; no odometer PID; freeze frame empty (`42 02 00 00 00`). |
| `misfire-f150` | 2012 Ford F-150 5.0 V8, VIN `1FTFW1EFXCFA27431`, user odometer 141,000 mi | Obvious misfire. Warning light on. | MIL on; stored **P0301, P0300**; pending P0301; permanent P0301; all monitors complete except EVAP incomplete; MIL distance 140 km; cleared 4,200 km / 255 warm-ups / 9,000 min; freeze frame P0301 @ 1850 rpm, 90 °C, 56 km/h, 42 % load; ATRV 14.2 V. |
| `lean-camry` | 2015 Toyota Camry 2.5, VIN `4T1BF1FK8FU918274`, user odometer 96,500 mi | Two common, cheap-ish faults. | MIL on; stored **P0171, P0442**; pending none; permanent P0171; EVAP incomplete; others complete; MIL distance 610 km; cleared 2,500 km / 255 warm-ups / 8,000 min; ATRV 13.9 V. |
| `clean-civic` | 2017 Honda Civic 2.0, VIN `2HGFC2F55HH512345`, user odometer 58,000 mi (93,342 km) | Clean car. Builds trust that we're not just finding problems. | MIL off; no codes; all supported monitors complete; cleared 12,000 km / 255 warm-ups / 30,000 min; **supports odometer PID A6 = 93,342.0 km** (matches the user's reading); ATRV 14.3 V. |
| `odo-mismatch-civic` (P1) | Same Civic, but odometer PID A6 = 141,200 km while the user entered 58,000 mi | Rolled-back odometer story | Triggers RF-ODO-MISMATCH. |
| `no-connect` | Unknown | Ignition off | `0100` → `UNABLE TO CONNECT`. Tests the error UI. |
| `drop-mid-scan` | Jetta | Bluetooth drops | Transport disconnects after 12 commands. Tests partial results + reconnect. |

The `misfire-f150` and `lean-camry` scenarios include a second ECU `7E9` (transmission) that answers `0100` and returns no DTCs. This exercises multi-ECU merging.

---

## 10. Scan orchestrator (`lib/scan/orchestrator.ts`)

### 10.1 Sequence and progress events

The orchestrator emits `ScanEvent`s (`{ step, status: 'running'|'done'|'skipped'|'failed', detail? }`) so the UI can animate.

| Step id | UI label | Commands |
|---|---|---|
| `connect` | Connect adapter | transport.connect, init 1–7 |
| `handshake` | Talk to the car | `0100`, `ATDPN`, `ATRV` |
| `discover` | (hidden) | `0120`…`01A0` as supported |
| `vin` | Read VIN | `0902` |
| `mil` | Warning light & codes | `0101`, `03`, `07`, `0A` |
| `readiness` | Self-tests | (from `0101`) |
| `history` | Reset history | `0121`, `0130`, `0131`, `014D`, `014E` |
| `freeze` | Snapshot when fault happened | `020200`, then `020400 020500 020C00 020D00` if a DTC is stored |
| `live` | Live data | `0104 0105 010C 010D 011F 012F 0142 01A6` (only the supported ones) |
| `enrich` | Vehicle & recalls | POST `/api/vin`, `/api/recalls` (server) |

### 10.2 `ScanResult` (persisted as JSON; zod schema in `scan/types.ts`)

```ts
type ScanResult = {
  schemaVersion: 1;
  startedAt: string; finishedAt: string; durationMs: number;
  transport: 'webbluetooth'|'mock'|'websocket'; scenarioId?: string;
  adapter: { version: string|null; protocol: string|null; protocolLabel: string|null; voltage: number|null };
  vin: { value: string|null; source: 'obd'|'manual'|null; checkDigitValid: boolean|null };
  ecus: string[];
  supportedPids: Record<string /*ecu*/, string[]>;
  mil: { on: boolean; dtcCount: number };
  monitors: Record<MonitorName, { state: MonitorState; continuous: boolean }>;
  ignition: 'spark'|'compression'|null;
  dtcs: Dtc[];                                     // stored + pending + permanent, tagged
  sinceCleared: { distanceKm: number|null; warmups: number|null; minutes: number|null; saturated: { distance: boolean; warmups: boolean } };
  withMil: { distanceKm: number|null; minutes: number|null };
  freezeFrame: null | { dtc: string|null; rpm?: number; coolantC?: number; speedKph?: number; loadPct?: number };
  live: Partial<{ loadPct: number; coolantC: number; rpm: number; speedKph: number; runtimeS: number; fuelPct: number; moduleV: number }>;
  odometer: { pidKm: number|null; userKm: number };
  engineRunning: boolean|null;                     // rpm > 300 → true
  errors: Array<{ step: string; code: string; message: string }>;  // non-fatal issues
  complete: boolean;                               // false if aborted/partial
  rawLog?: string[];                               // last 300 lines; dev only, stripped before sharing
};
```

### 10.3 Behavior rules

- Non-fatal step failures add to `errors` and the scan continues. Only `connect`/`handshake` failures are fatal.
- A disconnect mid-scan → `complete=false`. Keep what we have and offer **Reconnect & resume**, which re-runs only the missing steps.
- `engineRunning` = RPM > 300. If the engine is off, the copy says "Engine off: live data and charging checks skipped."
- Mock scans MUST finish in < 6 s (latency 20–80 ms per command), so the demo feels snappy but still shows the step animation.

---

## 11. Red-flag rules engine (`lib/rules/redflags.ts`)

Pure function: `evaluate(scan: ScanResult, vehicle?: VehicleInfo, recalls?: Recall[], config): RedFlag[]`.

```ts
type Severity = 'high'|'medium'|'info';
type RedFlag = { id: string; severity: Severity; title: string; dealerText: string; customerText: string;
                 evidence: Array<{ label: string; value: string }>; };
```

| ID | Condition | Severity | Title (dealer) | Customer text (plain English) |
|---|---|---|---|---|
| `RF-PERMANENT-ONLY` | ≥1 permanent DTC **and** 0 stored DTCs, and no `mil` step error | **high** | "Hidden fault: {code} still in memory" | "The warning light is off, but the car's computer still remembers a problem ({plainTitle}). This memory can't be erased with a scan tool. It clears only after the car re-tests itself and passes." |
| `RF-CLEARED-RECENT` | any of: distance since cleared < `CLEARED_KM_THRESHOLD` (default 160 km ≈ 100 mi), warm-ups < 10, minutes < 300 | **high** if `RF-PERMANENT-ONLY` also fires or ≥2 conditions hit; otherwise **medium** | "Codes cleared {distance} ago" | "The car's fault memory was reset recently, either by clearing codes or by disconnecting the battery. Some self-checks haven't finished yet, so we can't confirm everything is OK." |
| `RF-MONITORS-INCOMPLETE` | ≥2 supported **non-continuous** monitors incomplete | **medium** (exactly 1 → **info**) | "{n} self-tests not finished" | "Your car runs self-tests while you drive. {n} of them haven't finished yet: {list}." |
| `RF-MIL-ON` | MIL on | **high** | "Check-engine light is ON" | "The check-engine light is on, which means the car has confirmed a fault." |
| `RF-MIL-DISTANCE` | distance with MIL on > 0 | **medium** | "Driven {distance} with the light on" | "The car has been driven {distance} with the warning light on." |
| `RF-PENDING` | ≥1 pending DTC | **medium** | "Developing issue: {codes}" | "The car has noticed something it's still double-checking ({plainTitle})." |
| `RF-ODO-MISMATCH` | odometer PID available and abs(pid − user) > max(500 km, 2 % of user) | **high** | "Odometer mismatch" | "The mileage stored in the engine computer ({pid}) doesn't match the dashboard reading ({user})." |
| `RF-BATTERY` | engine off & V < 12.2 → "Battery low"; running & V < 13.0 → "Not charging properly"; running & V > 15.0 → "Over-charging" | **medium** | as named | "The battery/charging system reading was {v} V, outside the normal range." |
| `RF-NETWORK` | any U-code | **medium** | "Network communication fault" | "Some of the car's computers aren't talking to each other properly. Often wiring." |
| `RF-CODES-UNREAD` | `scan.complete` and an error in the `mil` step | **info** | "Some checks couldn't be read" | "Some checks couldn't be read, so the warning light or trouble codes may be missing. Ask for a second scan." Never shows the clean-car headline. |
| `RF-RECALLS` | ≥1 recall for make/model/year | **info** | "{n} recall(s) for this model" | "There are {n} safety recalls for this model and year. They may already have been fixed. Check with the manufacturer using the VIN." |
| `RF-SCAN-INCOMPLETE` | `scan.complete === false` | **info** | "Scan incomplete" | "We couldn't finish every check." |

**Trade-in Confidence** (`confidence.ts`): **Low** if any high flag; **Medium** if any medium flag or any stored DTC; **High** otherwise (never High for an unfinished scan or with `RF-CODES-UNREAD`). Always shown together with "why" (the top 2 reasons).

**Units:** all copy goes through `units.ts` (`UNITS=imperial|metric`). In imperial mode, 15 km shows as "9 miles".

**Tests:** for every rule, a test just under, at, and just over each threshold. One snapshot test per scenario of the full `RedFlag[]` output.

---

## 12. Vehicle enrichment (server-only)

### 12.1 VIN decode: NHTSA vPIC

- `GET https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/{VIN}?format=json` (free, no key)
- Map from `Results[0]`: `ModelYear, Make, Model, Trim, Series, BodyClass, DriveType, DisplacementL, EngineCylinders, EngineModel, FuelTypePrimary, ElectrificationLevel, TransmissionStyle, PlantCountry`.
- `VehicleInfo = { year, make, model, trim?, engine: { displacementL?, cylinders?, code? }, fuel?, drive?, body?, electrification? }`
- Cache forever by VIN (SQLite `vin_cache`).
- If the VIN is missing or decoding fails: the user picks year/make/model/engine manually from text inputs. The AI still works with that.

### 12.2 Recalls: NHTSA recalls API

- The findings screen shows the source and when the list was fetched. It cross-references a recall with a code only when the notice's own text names the code or uses the same specific term (`src/lib/rules/recallLinks.ts`), quotes that sentence, and never says the recall caused or fixes the code. With no match it says no supported link was found.

- `GET https://api.nhtsa.gov/recalls/recallsByVehicle?make={make}&model={model}&modelYear={year}` (free, no key)
- Map: `NHTSACampaignNumber, Component, Summary, Consequence, Remedy, ReportReceivedDate`.
- **Important:** results are per make/model/year, **not per VIN**, so they may already be repaired. The copy MUST say so, and link the user to the official VIN recall lookup at nhtsa.gov.
- Cache 24 h by `make|model|year`.

### 12.3 Mocks

In `NET_MODE=mock`, read `src/lib/sim/fixtures/vpic/{id}.json` and `.../recalls/{id}.json`. Recall fixtures MUST use obviously fake campaign numbers (`FIXTURE-0001`) and generic text, so we never present invented "real" recalls.

---

## 13. AI diagnosis engine (`lib/ai/diagnose.ts`, server-only)

### 13.1 Input (no PII)

```ts
type DiagnosisRequest = {
  vehicle: VehicleInfo;                 // year/make/model/engine…
  odometerKm: number;
  dtcs: Array<{ code: string; kind: 'stored'|'pending'|'permanent'; kb?: KbEntry }>;
  freezeFrame: ScanResult['freezeFrame'];
  monitors: ScanResult['monitors'];
  sinceCleared: ScanResult['sinceCleared'];
  live: ScanResult['live'];
  redFlags: Array<Pick<RedFlag,'id'|'severity'|'title'>>;
  region: string;                       // e.g. 'US-CA' (for legality notes)
};
```

### 13.2 Grounding

`kb/dtc.json` holds the generic SAE descriptions and common causes for the codes in Appendix A. The KB entry for every code in the request is included in the prompt. **For codes missing from the KB**, the AI may describe them, but the UI labels the title **"AI description, unverified"**.

### 13.3 Call pattern

- `@anthropic-ai/sdk` `messages.create` with model `AI_MODEL_DIAGNOSE` (default `claude-sonnet-5-5`).
- Exactly one tool, `submit_diagnosis`, whose `input_schema` is generated from the zod schema in §13.4. Force it with `tool_choice: { type: 'tool', name: 'submit_diagnosis' }`.
- Parse the tool input with zod. On validation failure, **one** repair attempt: send the zod error back as a `tool_result` with `is_error: true` and ask for a corrected call. After a second failure, return a `DiagnosisUnavailable` result. The UI then shows the KB-only fallback (titles + common causes from the KB, no AI ranking).
- Timeout 45 s. Cache by `sha256(stable-JSON(request))` in SQLite `ai_cache` for 7 days.

### 13.4 Output schema (zod)

```ts
const Likelihood = z.enum(['high','medium','low']);
const Urgency = z.enum(['safety','soon','monitor','cosmetic']);

const PartNeed = z.object({
  partType: z.string(),                 // canonical name, ideally from kb/part-taxonomy.json (e.g. "Downstream oxygen sensor")
  position: z.string().optional(),      // "Bank 1 Sensor 2", "Cylinder 1"
  qty: z.number().int().min(1).max(16),
  oemPreferred: z.boolean(),            // true when aftermarket quality varies a lot (sensors, coils on some makes)
  notes: z.string().max(240).optional() // e.g. "Replace plugs together as a set"
});

const Cause = z.object({
  id: z.string(),                       // slug, unique within the finding
  title: z.string().max(80),            // "Worn catalytic converter"
  likelihood: Likelihood,
  why: z.string().max(400),             // reasoning using the vehicle, mileage, freeze frame, related codes
  confirmBy: z.array(z.string().max(200)).min(1).max(4),   // concrete checks a tech can do
  repair: z.string().max(200),          // "Replace catalytic converter (bank 1)"
  parts: z.array(PartNeed).max(8),      // may be empty (e.g. "repair wiring", "tighten gas cap")
  laborHours: z.object({ low: z.number().min(0).max(40), high: z.number().min(0).max(40) }),
});

const Finding = z.object({
  code: z.string().regex(/^[PCBU][0-3][0-9A-F]{3}$/),
  kinds: z.array(z.enum(['stored','pending','permanent'])).min(1),
  title: z.string().max(100),           // plain title, prefer KB wording
  plainEnglish: z.string().max(500),    // for customers; reading level ≈ grade 8; no jargon without explanation
  urgency: Urgency,
  driveable: z.enum(['yes','yes-with-caution','no']),
  causes: z.array(Cause).min(1).max(5), // ordered by likelihood
  relatedCodes: z.array(z.string()).max(6),
});

const Diagnosis = z.object({
  summaryForDealer: z.string().max(600),
  summaryForCustomer: z.string().max(600),
  findings: z.array(Finding),
  generalNotes: z.array(z.string().max(240)).max(5),  // e.g. "Re-scan after a 50-mile drive to let monitors finish"
  disclaimer: z.string().max(240),
});
```

**Post-validation checks (code, not prompt):**

1. Every unique input DTC appears in exactly one finding. Codes that appear in several kinds are merged into one finding with several `kinds`.
2. `laborHours.low ≤ laborHours.high`.
3. Causes are sorted high → medium → low.
4. No URLs and no part-number-looking strings in diagnosis text. A heuristic regex catches tokens with ≥6 characters that mix letters and digits plus dashes, such as `06K-131-701-AB`. Strip them and log a warning. **Part numbers come only from the parts finder.**
5. If there are no DTCs but `RF-CLEARED-RECENT` fired, `generalNotes` MUST include advice to re-scan after a drive cycle. If the AI didn't include it, the code adds it.

### 13.5 System prompt (`prompts/diagnose.system.md`, starting point; keep it versioned)

```
You are an experienced, ASE-certified master technician helping a car dealership appraise a trade-in
and helping the car's owner understand the result. You receive read-only OBD-II scan data.

Rules:
- A trouble code is a symptom, not a diagnosis. For each code, list the most likely causes FOR THIS
  SPECIFIC VEHICLE (year, make, model, engine, mileage), ranked by likelihood, with your reasoning.
- Use related codes, freeze-frame data, readiness monitors and reset history as evidence. Example: a
  permanent code with recently cleared memory means the fault was very likely NOT repaired.
- For every cause give 1-4 concrete confirmation steps a technician can do in a shop.
- List the parts each repair needs as generic part TYPES with position and quantity.
  NEVER output part numbers, brands, prices or URLs. Another system finds those.
- Labor hours are ranges for a typical independent shop. Be realistic, not optimistic.
- Customer-facing text: plain English, short sentences, no unexplained jargon, never alarming, never
  accusatory. Battery disconnection also clears codes, so never imply that someone hid something.
- If you are unsure, say so and lower the likelihood. Never invent technical service bulletins.
- Return your answer ONLY by calling the submit_diagnosis tool.
```

User message: a compact JSON block of the `DiagnosisRequest` plus the KB entries.

### 13.6 Mock mode

`AI_MODE=mock` returns `lib/ai/fixtures/diagnosis/{fixtureId}.json`, chosen by scenario id or request hash. If no fixture matches, return the deterministic KB-only fallback. `scripts/record-ai-fixtures.ts` (human-run, live) records real responses for the demo scenarios into fixtures, so mock mode shows *real* model output.

### 13.7 Eval set (`scripts/eval-ai.ts`, human-run, live)

| # | Vehicle | Codes / context | Must include causes (keyword match, case-insensitive) |
|---|---|---|---|
| 1 | 2014 VW Jetta 1.8T, 112k mi | permanent P0420, cleared recently | catalytic converter; oxygen/O2 sensor; exhaust leak |
| 2 | 2012 F-150 5.0, 141k mi | P0301, P0300, freeze frame 1850 rpm | ignition coil; spark plug; injector |
| 3 | 2015 Camry 2.5, 96k mi | P0171 | vacuum leak; mass air flow/MAF; fuel pressure/pump/filter/injector (any) |
| 4 | 2015 Camry 2.5 | P0442 | gas cap/fuel cap; EVAP hose/line; purge or vent valve (any) |
| 5 | Any | P0128 | thermostat; coolant temperature sensor |
| 6 | Any | P0300 alone | spark plug or coil; vacuum leak; fuel |
| 7 | Any | P0700 | must say "transmission control module has its own codes / scan TCM" |
| 8 | Any | U0100 | wiring/connector/power/ground; ECM/PCM |
| 9 | Any | P0562 + 12.0 V running | alternator; battery; wiring/ground |
| 10 | Any | no codes, all monitors complete | `findings` is empty; positive summary |

**Pass bar:** 100 % schema-valid; ≥ 80 % of expected cause keywords found across the set; 0 part numbers or URLs in diagnosis output. Write a report to `artifacts/eval-ai-{date}.md`.

---

## 14. AI parts finder (the centerpiece)

### 14.1 Goal

For each **part need** of each **selected cause**, produce what a parts counter or a curious owner would want:

- What exactly to buy (part type, position, qty)
- **OEM part number(s)** when a source confirms them
- 1–3 **aftermarket alternatives**
- **Price** (low–high), **supplier**, **link**, **retrieved at**
- **Fitment confidence**: `confirmed` / `likely` / `check`
- Legality or quality notes (e.g., CARB-compliant catalytic converters required in CARB states; "OEM recommended for this sensor")

Then: a **parts order** (aggregated, quantities, totals, CSV) and **parts costs feeding the estimate**.

### 14.2 Pipeline

```
Diagnosis (causes → PartNeed[])
      │
      ▼
normalize(partType) via kb/part-taxonomy.json   → canonical type + synonyms + search keywords
      │
      ▼
for each (vehicle, canonical type, position):   cache lookup (24 h) ──hit──▶ PartsResult
      │ miss
      ▼
providers in parallel (each with timeout):
   ├─ MockCatalogProvider      (always on in mock mode; on in live mode for the demo vehicles)
   ├─ ClaudeWebSearchProvider  (live mode; two-phase: search → extract; URL verification)
   └─ EbayBrowseProvider       (P1; only if EBAY_CLIENT_ID/SECRET set)
      │
      ▼
merge + dedupe (by normalized part number, else by URL) → rank → pick recommended + ≤3 alternatives
      │
      ▼
PartsResult per need  → UI cards, estimate, order list
```

### 14.3 Part taxonomy (`kb/part-taxonomy.json`)

Each entry looks like this:

```json
{ "id": "o2-sensor-downstream",
  "name": "Downstream oxygen sensor",
  "synonyms": ["rear O2 sensor", "post-cat O2 sensor", "oxygen sensor bank 1 sensor 2", "lambda sensor (rear)"],
  "searchKeywords": ["downstream oxygen sensor", "O2 sensor bank 1 sensor 2"],
  "oemPreferredDefault": true,
  "laborDefault": { "low": 0.4, "high": 1.0 },
  "notes": ["Use anti-seize on threads unless pre-coated"] }
```

Seed at least 40 types covering the causes for the Appendix A codes: catalytic converter (front/rear), upstream/downstream O2 sensors, air-fuel ratio sensor, ignition coil, spark plug (set), fuel injector, MAF sensor, intake gasket, PCV valve, vacuum hose, fuel pump, fuel filter, fuel cap, EVAP purge valve, EVAP vent valve, EVAP hose, charcoal canister, thermostat (with gasket), coolant temperature sensor, cam/crank position sensors, knock sensor, throttle body, EGR valve, VVT solenoid, timing chain kit, battery, alternator, wheel speed sensor, vehicle speed sensor, transmission range sensor, torque converter solenoid, exhaust gasket, flex pipe, engine air filter, serpentine belt, wiring repair (pseudo-part, no search), diagnostic labor (pseudo).

Unknown part types fall back to `{ id: 'other', name: <as given>, searchKeywords: [<as given>] }` and are flagged `taxonomyMatch: false`.

### 14.4 Provider interface

```ts
type PartQuery = { vehicle: VehicleInfo; vin?: string; partType: TaxonomyEntry; position?: string; qty: number;
                   region: string; currency: string; preferOem: boolean };

type PartOffer = {
  title: string;                       // listing/product title as found
  brand?: string;
  partNumber?: string;                 // as printed by the source
  partNumberNormalized?: string;       // uppercase, no spaces/dashes/dots
  kind: 'oem'|'aftermarket'|'remanufactured'|'used'|'unknown';
  price?: { amount: number; currency: string };
  supplier: string;                    // "Dealer parts site", "eBay", domain name…
  url?: string;
  retrievedAt: string;                 // ISO
  fitment: 'confirmed'|'likely'|'check';
  fitmentReason: string;               // "Part number listed for 2014 Jetta 1.8T on source"
  source: 'mock'|'claude-web'|'ebay';
  verified: boolean;                   // true only if URL check (§14.6) passed or source is mock/ebay API
  notes?: string[];
};

interface PartsProvider {
  id: 'mock'|'claude-web'|'ebay';
  isEnabled(cfg: Config): boolean;
  search(q: PartQuery, signal: AbortSignal): Promise<PartOffer[]>;
}
```

### 14.5 Providers

**A. `MockCatalogProvider`**
- Reads `lib/parts/fixtures/catalog.json`, which contains realistic but **clearly fixture** offers for each demo vehicle × part type used by the demo diagnoses. Supplier names are generic ("OEM Dealer Parts (fixture)", "AutoParts Store (fixture)"), URLs are `https://example.com/fixture/...`, and part numbers are marked `FX-` (e.g., `FX-06K131701`).
- The UI shows a small "Demo data" chip on fixture offers. **Never present fixture data as real.**

**B. `ClaudeWebSearchProvider` (live)**

Two phases. This keeps extraction reliable and lets us verify URLs.

*Phase 1: Research* (`AI_MODEL_PARTS`, default `claude-sonnet-5-5`)
- Tools: `[{ type: 'web_search_20250305', name: 'web_search', max_uses: PARTS_MAX_SEARCHES_PER_NEED (default 4) }]`. You MAY use a newer `web_search_2026xxxx` version if the SDK and docs in use support it; log the choice in `DECISIONS.md`. Optional `user_location` from config for regional pricing.
- Handle `stop_reason === 'pause_turn'` by continuing the conversation (send the assistant content back) up to 3 times.
- Prompt:

```
Find replacement parts for: {qty} × {partType.name} {position?} for a {year} {make} {model} {trim?}
with {engine}. VIN: {vin or "unknown"}. Region: {region}. Currency: {currency}.
Goals, in order:
1) The OEM part number(s) for this exact vehicle and position (from a dealer parts catalog or
   OEM parts retailer page that lists this vehicle).
2) Up to 3 reputable aftermarket alternatives that list this vehicle in their fitment, with prices.
Rules: Only report facts you saw on pages in your search results. Include each page's URL.
If fitment depends on trim/engine/production date, say so. If {partType} is a catalytic converter
and the region is a CARB state, only list CARB-compliant (EO-numbered) units, or say none found.
Finish with a concise summary of what you found.
```

*Phase 2: Extract* (`AI_MODEL_EXTRACT`, default `claude-haiku-5-5`)
- Input: Phase 1's final text, plus the list of **all URLs that appeared in `web_search_tool_result` blocks** (the "seen URLs" set) and in citations.
- Forced tool `report_offers` with the `PartOffer[]` schema (minus `retrievedAt`, `verified` and `source`, which the server sets).
- Prompt: "Convert the research notes into offers. Use only facts present in the notes. Omit any field you're unsure about. Never construct or guess URLs."

**C. `EbayBrowseProvider` (P1)**
- OAuth client-credentials application token (cache until expiry).
- `GET https://api.ebay.com/buy/browse/v1/item_summary/search` with `q` = searchKeywords[0] (+ position), `compatibility_filter=Year:{y};Make:{mk};Model:{md};Trim:{t};Engine:{e}` (omit unknown fields), `filter=conditions:{NEW}`, `limit=10`, and the Motors parts category. **Look the category id up with the Taxonomy API once and store it in config. Don't hard-code a guessed id.**
- Map `itemSummaries[]` → `PartOffer` (`supplier: 'eBay – ' + seller.username`, `url: itemWebUrl`, `fitment: compatibilityMatch === 'EXACT' ? 'likely' : 'check'`, `kind: 'aftermarket'` unless the title contains "OEM"/"Genuine" → `'oem'`; flag that as unverified OEM).

### 14.6 URL verification (anti-hallucination, MUST)

`verifyUrls.ts`:
- Build `seen = Set(normalize(url))` from every `web_search_tool_result` block and every citation in Phase 1. Normalizing means: lowercase host, strip trailing slash, strip `utm_*` params.
- For each extracted offer: if `url` ∈ `seen`, then `verified = true`. If the URL isn't in `seen` but its **host** is in `seen`'s hosts, then `verified = false`, keep the offer, and set fitment to `check` and the note "link not verified". Otherwise drop the URL; if the offer has no URL left, drop the price too and keep it only as a hint.
- Unit tests with crafted fixtures: exact match, utm variant, host-only, invented host.

### 14.7 Merge and rank (`rank.ts`)

1. Normalize part numbers (`toUpperCase()`, remove `[\s\-.]`).
2. Group offers by normalized part number. Offers without a part number group by URL.
3. **Fitment** for a group = best of its members (`confirmed` > `likely` > `check`). A part number confirmed by ≥2 independent domains → `confirmed`.
4. Score = fitment (confirmed 100 / likely 60 / check 20) + verified (20) + kind bonus (OEM +15 if `preferOem`, else aftermarket +10 if price < OEM median) + price component (cheaper = up to +15 within the same fitment tier) − missing price (−10).
5. **Recommended** = top score. **Alternatives** = the next 3, with at least one of a different `kind` when available.
6. Price range for the need = min..max of the recommended + alternatives' prices × qty.

### 14.8 `PartsResult`

```ts
type PartsResult = {
  needKey: string;                        // `${findingCode}:${causeId}:${taxonomyId}:${position??''}`
  partType: TaxonomyEntry; position?: string; qty: number;
  recommended: PartOffer | null;
  alternatives: PartOffer[];
  priceRange: { low: number; high: number; currency: string } | null;
  status: 'ok'|'partial'|'none'|'error';
  searchLinks: Array<{ label: string; url: string }>;  // deterministic fallbacks, never "listings"
  providerErrors: Array<{ provider: string; message: string }>;
  retrievedAt: string;
};
```

`searchLinks` are deterministic search URLs (for example a web search query `"{year} {make} {model} {engine} {partType} {position}"`), labelled honestly ("Search the web for this part"). They are always present when status ≠ `ok`.

### 14.9 Cost and speed controls

- Search parts only for causes with likelihood **high** or **medium**, and only the first 2 causes per finding, unless the user taps "Find parts" on a low-likelihood cause.
- `PARTS_MAX_NEEDS_PER_APPRAISAL` (default 8). Run at most 3 needs concurrently. Timeout per need: 40 s live, 2 s mock.
- Cache key: `sha256(year|make|model|trim|engineKey|taxonomyId|position|region)` → 24 h.
- `scripts/prewarm-demo.ts` fills the cache for the hero scenario so the stage demo is instant even with live mode on.

### 14.10 What the user sees (summary; full UI in §16)

- Under each cause: "**Parts needed**" rows → tap a row → a sheet with the recommended part (part #, brand, OEM/Aftermarket chip, price, supplier, fitment badge, "View" link, retrieved time) and up to 3 alternatives.
- Toggle **Add to order** (default on for the top cause of each finding).
- Fitment badge copy: **Confirmed fit** (green check), **Likely fit** (amber), **Check fit with VIN** (grey). Always with a tooltip saying "Verify with the VIN at the parts counter before ordering."

---

## 15. Estimate and trade-in math (`lib/estimate/estimate.ts`)

### 15.1 Inputs

`Diagnosis`, `PartsResult[]`, selected causes, config: `LABOR_RATE` (default 150), `CURRENCY` (default USD), `SHOP_SUPPLIES_PCT` (default 5 % of labor), `DIAG_HOURS_PER_UNCONFIRMED` (default 0.5), `UNCERTAINTY_RESERVE` (default 300, applied when `RF-CLEARED-RECENT` or `RF-MONITORS-INCOMPLETE` fires), base trade value (optional).

### 15.2 Lines

For each finding, three scenarios:

- **Expected:** the top cause → its parts at recommended prices × qty + labor at the midpoint of the hours range × rate.
- **Low:** the cheapest cause (by parts low + labor low).
- **High:** the most expensive cause (by parts high + labor high).

Plus per finding: diagnostic labor (`DIAG_HOURS_PER_UNCONFIRMED × rate`) when the top cause isn't `high` likelihood. Then add shop supplies, then the uncertainty reserve (as a separate line). If a part has no price, use `kb/labor-defaults.json` for labor and show "parts price unknown" in the line (excluded from the sum, flagged in the UI).

### 15.3 Output

```ts
type Estimate = {
  currency: string; laborRate: number;
  lines: Array<{ findingCode: string; label: string; kind: 'parts'|'labor'|'diag'|'supplies'|'reserve';
                 low: number; expected: number; high: number; note?: string }>;
  totals: { low: number; expected: number; high: number };
  tradeIn?: { base: number; suggested: number; deduction: number; explanation: string[] };  // dealer only
};
```

`suggested = base − totals.expected` (never below 0). `explanation` lists the 3 biggest deductions in plain words.

### 15.4 Worked example (hero scenario with fixture prices; MUST be a unit test)

Fixture parts: OEM catalytic converter $1,450; aftermarket catalytic converter $520; downstream O2 sensor $95. Labor: cat 1.5–2.5 h; O2 0.5–1.0 h; rate $150; supplies 5 %; reserve $300; diag 0.5 h (top cause is high, so no diag line).

- Expected (cat, aftermarket recommended in fixture): parts 520 + labor 2.0 h × 150 = 300 → **820**
- Low (O2 sensor): 95 + 0.5 × 150 = 75 → **170**
- High (OEM cat): 1,450 + 2.5 × 150 = 375 → **1,825**
- Supplies 5 % of labor: low 3.75, expected 15, high 18.75
- Reserve: +300 (all three)
- **Totals:** low **473.75**, expected **1,135.00**, high **2,143.75**

Rounding: compute in cents (integers). Display to whole currency units with `Intl.NumberFormat`.

---

## 16. UI/UX specification

> **Visual design superseded (29 Nov 2026, #109).** The look is now Apple (iOS 26/27) dark mode: black background,
> dark-grey inset cards, one blue accent, SF Pro / Inter, glass navigation. [docs/design.md](docs/design.md) replaces
> §16.1–16.4 (direction, tokens, type, motion) and the peach, pink, pixel-font and pixel-car details in §16.6. Every
> screen is dark, including the customer report; print is light. Screen contents and behaviour in §16.5–16.8 still apply.

### 16.1 Design direction

**"Retro soul, pro tools."** A nod to the AFTERLIFE event branding (deep indigo night sky, peach and pink pixel lettering) in the **brand moments** (logo, scan animation, hero numbers), while the working screens stay clean, high-contrast and fast. It should feel like a confident diagnostic tool that happens to have a wink of 8-bit soul. Not a toy.

- Dealer app: **dark theme** by default (indigo). Readable outdoors thanks to high-contrast text and big type.
- Customer report: **light theme**, print-friendly, calm, trustworthy.

### 16.2 Design tokens (`styles/tokens.css`)

```css
:root {
  /* surfaces (dealer, dark) */
  --bg: #12143A; --surface: #1C1F52; --surface-2: #262A6B; --border: #343A85;
  --separator: rgba(179,182,222,.16);
  --text: #F5F5FC; --text-muted: #B3B6DE; --text-faint: #9497CB;
  /* brand */
  --peach: #F7D08A; --pink: #EE6AA7; --sky: #4E5BA6; --on-peach: #12143A;
  /* semantic; each has a 10% tinted fill (--ok-fill etc.) for pills and notices */
  --ok: #38D996; --warn: #FFB547; --bad: #FF5C6C; --info: #6CB4FF; --focus-ring: var(--peach);
  /* radii/spacing */
  --r-sm: 8px; --r-md: 14px; --r-lg: 22px;
  --s-1: 4px; --s-2: 8px; --s-3: 12px; --s-4: 16px; --s-5: 24px; --s-6: 32px; --s-7: 48px;
  --shadow-card: 0 1px 2px rgba(5,6,26,.35), 0 8px 24px rgba(5,6,26,.25);
  --shadow-pop: 0 0 0 1px var(--border), 0 12px 32px rgba(0,0,0,.35);
}
.report-light {
  --bg: #FFFFFF; --surface: #F6F6FB; --surface-2: #ECEDF7; --border: #DADCEC; --separator: rgba(21,23,58,.1);
  --text: #15173A; --text-muted: #4D5080; --text-faint: #5C5F8C;
  --ok: #0B7F50; --warn: #8A5100; --bad: #B01E33; --info: #1A5FA8; --focus-ring: var(--info);
}
```

The tokens are also Tailwind colours (`bg-surface`, `text-muted`, `border-separator`, `text-peach`, `bg-ok` …; see `tailwind.config.js`). The light semantic colours are darker than first planned so 13 px pills on their tinted fill pass AA.

**Look:** Apple-style grouped cards (rounded `--r-md`, hairline `--separator` border, `--shadow-card`), list rows with separators instead of grids of bordered boxes, a translucent sticky top bar and an optional sticky bottom action bar. No decorative chrome on working screens.

Every text/background pair MUST pass WCAG AA (≥4.5:1 for body, ≥3:1 for ≥24px text). An automated axe check runs in E2E.

### 16.3 Typography

- **Silkscreen** (pixel): logo wordmark, scan-step counter, hero numbers in red-flag cards ("9 MILES"). Never for body text.
- **Inter**: everything else. Body 16 px minimum on mobile; secondary 15 px; footnotes 13 px; headings 20 (section) / 28–34 (page title).
- **JetBrains Mono**: DTC codes, part numbers, VIN, URLs only (with `translate="no"`). Not for labels or buttons.
- **Sentence case** for titles, labels and buttons ("New appraisal", "Create signed report"). No all-caps labels.
- Numbers use `font-variant-numeric: tabular-nums` in tables.

### 16.4 Motion

- Scan steps: each step row goes from a grey dot to a spinning pixel ring to a check (`--ok`). 150–250 ms transitions.
- Red-flag card: slides up 16 px and fades in, with a soft pink glow pulse **once** (not looping).
- Respect `prefers-reduced-motion`: no glows, no slides, instant states.

### 16.5 Components (`src/components`)

`AppShell` (top bar with back, title, overflow), `BigButton`, `Button` (primary/secondary/ghost/danger), `Card`, `SeverityBadge` (icon + label + color), `FitmentBadge`, `LikelihoodMeter` (3 segments + label), `KindChip` (OEM/Aftermarket/Reman/Used/Demo data), `CodeChip` (mono, copyable), `StepList` (scan steps), `MonitorGrid`, `StatTile`, `MoneyRange` ("$470 – $2,140", expected bold), `Sheet` (bottom sheet on mobile, side panel on desktop), `Toggle`, `EmptyState`, `ErrorState` (title, message, primary action, secondary "Use demo car"), `Toast`, `QrCode`, `VinDisplay` (mono, groups 3-6-8, copy button), `Disclaimer`.

Built so far (`src/components/ui.tsx`): `PageShell` is the AppShell (top bar with back link and an `action` slot, large title, optional `subtitle` and sticky `footer` action bar); `Panel` (section title outside the card, `aside` count, `note` footnote, `flush` for lists); `Rows`/`Row` (list rows); `Stat` (small label–value tile for grids); `Field` (label–value list row); `StatTile`; `Pill` and `SeverityBadge`; `LikelihoodMeter` (3 segments + label); `Notice` (inline warn/info/bad banner); `CodeChip`; `VinDisplay`; `Loading`; `Spinner`; `ErrorState`; and the `primaryButton`/`secondaryButton`/`ghostButton`/`inputClass`/`labelClass` class strings.

Every interactive element: ≥44×44 px, visible focus ring (`2px solid var(--focus-ring)`), and an accessible name. The root layout has a "Skip to content" link to `#main`.

### 16.6 Screens (mobile 390×844 first; desktop ≥1024 uses a centered 720 px column, and the diagnosis screen uses 2 columns)

**S0 – Appraisals (home)**
- Top: pixel wordmark "TRUST THE TRADE-IN" (peach with pink drop shadow, echoing the event logo). Sub-line: "Old phone. Honest cars."
- Primary BigButton: **+ New appraisal**.
- List of recent appraisals: card with year/make/model, odometer, date, Trade-in Confidence chip, flags count. Tap → findings.
- Empty state: an illustration of a pixel car plus "No appraisals yet. Try the demo car to see how it works." [Try demo car]

**S1 – New appraisal**
- Fields: Odometer on the dash (number + unit toggle, required), Customer first name (optional, "stays on this device"), Base trade value (optional, dealer only, currency), Region (defaults from config).
- Checkbox (required): "Customer agrees to a read-only diagnostic scan. Nothing on the car is changed."
- Primary: **Continue to connect**.

**S2 – Connect**
- Illustration: where the OBD port is ("under the dashboard, left of the steering column, within reach of your knee"), then "Ignition ON. Engine running is best."
- Primary: **Connect adapter** (calls `requestDevice` from the tap).
- Secondary: **Use demo car** → scenario picker (cards: hero "Looks perfect… or is it?" Jetta; F-150 misfire; Camry lean; Civic clean; error demos tucked under "More").
- Help accordion: "Adapter not showing?" (BLE vs classic Bluetooth; adapter light; phone Bluetooth on; Chrome required).
- **S2b – Unsupported browser** (no `navigator.bluetooth`): "This browser can't talk to Bluetooth adapters. Use Chrome on an Android phone, or try the demo car." [Use demo car] [Copy link to open in Chrome]

**S3 – Scanning**
- `StepList` with the 8 visible steps (§10.1). A big pixel counter (e.g., "04/08"). Elapsed time. **Cancel**.
- Below it, live "discoveries" pop in as small chips: "VIN 3VWD17AJ9EM359623", "Protocol: CAN 11-bit 500k", "Battery 14.1 V".
- On fatal error: `ErrorState` with the mapped message and [Try again] [Use demo car].
- On finish: auto-navigate to Findings after 600 ms with a "Scan complete" toast.

**S4 – Findings**
- Header: "2014 Volkswagen Jetta · 1.8T · 112,400 mi", VIN (mono), Trade-in Confidence badge (Low/Medium/High), with the "why" shown beneath.
- **Red flags** section (only if any), sorted high → info. High cards are large: the pixel hero number ("9 MILES") + title + one-line explanation + "Evidence" disclosure (label/value pairs, e.g., "Distance since codes cleared: 15 km (9 mi)", "Warm-ups since cleared: 2", "Permanent code: P0420").
- **Fault codes:** `CodeChip` + plain title + kind chips (Stored / Pending / Permanent) + KB/AI-unverified marker.
- **Self-tests:** `MonitorGrid` with Complete ✓ / Not finished ◔ / Not supported –.
- **Live data:** StatTiles: Battery/charging V, Coolant °C/°F, RPM, Engine running yes/no.
- **Recalls:** count + list (campaign, component, summary), with the "may already be fixed" note and a link to the official VIN lookup.
- Sticky bottom CTA: **See likely repairs & parts →** (disabled with an explanation if there are no codes and no flags; then the CTA is **Create customer report**).

**S5 – Diagnosis & Parts**
- Loading: skeleton cards plus rotating honest status ("Reading the codes…", "Ranking likely causes for a 2014 Jetta…", "Looking up parts…"). Never fake progress percentages.
- One card per finding:
  - Header: CodeChip + title + urgency badge + "Driveable: yes / with caution / no".
  - "What this means" (`plainEnglish`).
  - **Likely causes** list: each with LikelihoodMeter, title, short "why", disclosure "How to confirm" (bullets), "Repair", labor range, and "**Parts needed**" rows.
  - Part row: part type + position + qty → right side shows the recommended price or "Finding parts…" / "No verified listing". Tap → **PartSheet**.
  - **PartSheet:** recommended offer at the top (title, brand, part # mono with copy, KindChip, price, supplier, FitmentBadge, "View" link, "Retrieved 2:14 AM") plus up to 3 alternatives in compact rows, plus notes (e.g., CARB), plus fallback search links when needed. Toggle **Add to order**.
- Disclaimer at the bottom (from `diagnosis.disclaimer` + a static line: "Codes are symptoms. Confirm the cause before ordering parts.").
- Sticky CTA: **Review estimate →**

**S6 – Estimate**
- `MoneyRange` hero: "Recon estimate: $474 – $2,144 · expected **$1,135**".
- Itemized table by finding (label, low, expected, high, note), with expandable rows.
- Settings chips: Labor rate $150/h (tap to edit), Currency, Reserve on/off.
- **Dealer-only panel** (hidden on the customer report): Base value → Suggested offer → deduction explanation bullets. "Share offer math with customer" toggle (default off).
- CTAs: **Parts order →**, **Share with customer**.

**S7 – Parts order**
- Grouped by supplier (or "Unpriced"). Rows: part type, part # (mono), brand, kind, qty stepper, unit price, extended price, fitment badge, link icon.
- Totals per supplier and overall. Banner: "Verify fitment with VIN {VIN} before ordering."
- Actions: **Export CSV**, **Print parts-counter sheet** (print stylesheet: white, VIN big at the top, table, signature line "Checked by ____"), **Copy as text**.

**Share** (`/appraisal/[id]/share`, step 6 of the step bar): the customer link and QR code on their own screen. The same panel stays on Estimate, and on Findings for a clean car.

**S8 – Customer report** (`/r/[token]`, `.report-light`)
- Header: small wordmark plus "Your vehicle check · {date}". Car: year/make/model, odometer.
- **Summary** in 3 bullets (from `summaryForCustomer` + confidence).
- **What we found:** a card per finding: plain title, `plainEnglish`, likely fix, cost range, urgency in plain words.
- **What this means for the value** (only if the dealer enabled it): deduction bullets.
- **What we couldn't check** (honesty section): unfinished self-tests, unsupported data, "this is not a full mechanical inspection".
- **Parts & costs** (collapsible), plus QR code to this page, plus a "Print / Save as PDF" button.
- Footer disclaimer and "Scanned with Trust The Trade-in: an old phone, given a second life."

**S9 – Settings**
- Device card: "This scanner is running on a {model} ({year if known}). Welcome to its afterlife." Use `navigator.userAgentData.getHighEntropyValues(['model'])` where available. If it isn't, let the user type the model.
- Labor rate, currency, units, region, AI mode (mock/live, shown only in dev), parts providers on/off, extra BLE service UUIDs, clear cache.

**S10 – Verify** (`/verify/[reportId]`, public, `.report-light`, mobile-first)
- Calls `GET /api/reports/:reportId/verify` and, where HTTPS allows, also `checkReportInBrowser()` with the key from `/api/report-key`.
- A large status block, never colour alone (icon, text and colour):
  - **Verified: unchanged since the scan on {date}**
  - **Changed: this report was edited after signing**
  - **Report not found**
  - **Unable to verify**
- Below it, the report: vehicle and the VIN read from the car, scan time, odometer, red flags with evidence, codes, self-tests, reset evidence, the demo-data label when `demo` is true.
- Only present the content as trustworthy when the status is verified.
- Footer: "What this proves: the report hasn't changed since our server signed it. It doesn't prove the car or the adapter weren't tampered with."

**S11 – Check a copy** (public)
- Paste or upload a report file (`{payload, signature, kid}`). Calls `POST /api/reports/verify`, with the same four states as S10.
- In demo mode, a button loads the valid example and "an edited copy" from `/api/demo/report-examples`.

**S12 – Test drive** (P1)
- A start/stop recording screen with elapsed time and a few live values.
- While recording, live alerts for very hot or still-cold coolant and low or high charging voltage (`src/lib/drive/alerts.ts`). Each states the value read and why it is flagged, as general guidance and not a diagnosis. A reading that is missing or out of date raises nothing. No sound and nothing to tap.
- Afterwards, findings in plain words, sorted by severity, each with its evidence.
- Above the findings, "Idle and rolling": the first reading with the car stopped and the engine running, and the fastest later reading (20 km/h or more) of the same drive. Coolant, voltage and fuel trims show both values and the change, with no verdict. A value either reading lacks is listed with the reason. It appears only after recording stops.
- Demo mode plays the scripted drives.

**S13 – Fault code reference** (P1, public, `/reference`)
- The codes in `kb/dtc.json` with a search box, and the guidance for unfinished self-tests with its sources. General definitions only, never anything about a car.
- `public/sw.js` saves this page and its files on the first visit to the app (needs HTTPS or localhost), so it opens without a connection. It says then that live lookups are not available and have not run.
- Nothing else is saved: no `/api` answer, appraisal or report. Any other page opened offline says it needs a connection.
- Linked from Settings. Scans, demo ones included, still need the server.

### 16.7 Copy deck (examples; keep the tone)

| Situation | Copy |
|---|---|
| Clean car | "Good news: no fault codes, and every self-test has finished. This car's computer has nothing to hide." |
| Cleared + permanent (dealer) | "Codes cleared 9 mi ago. P0420 still in permanent memory, so the fault was likely not repaired." |
| Cleared + permanent (customer) | "The car's fault memory was reset recently, which happens when codes are cleared or the battery is disconnected. The computer still remembers one problem with the exhaust's catalytic converter system. It will only forget it once the car re-tests itself and passes." |
| Parts none found | "We couldn't find a verified listing for this part. Use the search link, or ask the parts counter with the VIN." |
| AI unavailable | "Smart diagnosis is offline right now. Showing standard code descriptions instead." |
| Unsupported data | "This car doesn't report {thing}. That's normal for some models." |

Banned words in customer copy: "tampered", "fraud", "hiding", "lied", "scam". A unit test greps the copy files and fixtures for them.

### 16.8 States checklist (every screen MUST have)

Loading, empty, error (with a recovery action), partial (some data missing), offline (cached/mock notice), and reduced-motion variants. E2E screenshots cover at least loading/success/error for S2–S5.

---

## 17. Data model and persistence

### 17.1 Tables (drizzle, SQLite at `./data/app.db`)

```
appraisals(id TEXT PK, created_at, updated_at, status TEXT,            -- draft|scanned|diagnosed|estimated|shared
           customer_first_name TEXT NULL, user_odometer_km REAL, base_value_cents INT NULL, region TEXT,
           vehicle_json TEXT NULL, scan_json TEXT NULL, redflags_json TEXT NULL,
           diagnosis_json TEXT NULL, parts_json TEXT NULL, estimate_json TEXT NULL,
           selected_causes_json TEXT NULL, order_json TEXT NULL, scenario_id TEXT NULL)
share_tokens(token TEXT PK, appraisal_id TEXT, created_at, expires_at, revoked INT DEFAULT 0, show_offer INT DEFAULT 0)
vin_cache(vin TEXT PK, json TEXT, fetched_at)
recall_cache(key TEXT PK, json TEXT, fetched_at)
ai_cache(key TEXT PK, kind TEXT, json TEXT, created_at, expires_at)
parts_cache(key TEXT PK, json TEXT, created_at, expires_at)
```

JSON columns are validated with zod on read *and* write. Store a `schemaVersion` inside each JSON blob.

### 17.2 IDs

`appraisals.id` = ULID-like sortable id (implement with `crypto.randomUUID()` + timestamp prefix, or add a tiny ULID function; no dependency needed). Share token = 22-char base64url from 16 random bytes.

---

## 18. API routes (Next.js route handlers)

> **v2: `docs/api.md` is the authoritative API contract.** It documents every route, field, nullable field and error code. The table below is the v1 list and is kept for history. Added in v2:
> - signed reports: `POST /api/appraisals/:id/report`, `GET /api/reports/:reportId`, `GET /api/reports/:reportId/verify`, `POST /api/reports/verify`, `GET /api/report-key`
> - scan status: `PUT /api/appraisals/:id/scan-status`
> - demo: `GET /api/demo/scenarios`, `GET /api/demo/scenarios/:id/scan`, `POST /api/demo/appraisals`, `POST /api/demo/report-examples`
> - PIN: `GET|POST /api/pin`
>
> Error bodies are `{ error: { code, message, action } }` from `src/lib/errors/catalog.ts`.

| Method & path | Body / query | Returns | Notes |
|---|---|---|---|
| `POST /api/appraisals` | `{ userOdometerKm, customerFirstName?, baseValueCents?, region }` | `{ id }` | |
| `GET /api/appraisals` | — | list (summary fields) | newest first, limit 50 |
| `GET /api/appraisals/:id` | — | full appraisal | |
| `PUT /api/appraisals/:id/scan` | `ScanResult` | `{ redFlags, vehicle, recalls }` | server runs enrichment + rules (rules also run client-side for instant UI; the server is authoritative) |
| `POST /api/vin` | `{ vin }` | `VehicleInfo` | vPIC or fixture |
| `POST /api/recalls` | `{ make, model, year }` | `Recall[]` | |
| `POST /api/appraisals/:id/diagnose` | — | `Diagnosis` | cached; mock or live |
| `POST /api/appraisals/:id/parts` | `{ needKeys?: string[] }` | `PartsResult[]` | default: needs from high/medium causes |
| `PUT /api/appraisals/:id/selection` | `{ selectedCauses, orderOverrides }` | `{ estimate, order }` | recompute |
| `GET /api/appraisals/:id/order.csv` | — | CSV | `Content-Disposition: attachment` |
| `POST /api/appraisals/:id/share` | `{ showOffer: boolean }` | `{ url, token }` | |
| `DELETE /api/share/:token` | — | 204 | revoke |

All inputs are validated with zod. Error shape: `{ error: { code, message } }` with the right HTTP status. If `APP_PIN` is set, dealer routes require an `x-app-pin` header or cookie (simple gate); `/r/[token]` is public.

**CSV columns (exact order):** `line,finding_code,part_type,position,part_number,brand,kind,qty,unit_price,ext_price,currency,supplier,url,fitment,verified,retrieved_at,notes`. Escape per RFC 4180. Use a UTF-8 BOM so Excel opens it cleanly.

---

## 19. Configuration and environment variables (`.env.example`)

```
# Modes
AI_MODE=mock                 # mock | live
NET_MODE=mock                # mock | live (vPIC, recalls, eBay)
DEMO_DEFAULT_SCENARIO=cleared-jetta

# Anthropic
ANTHROPIC_API_KEY=
AI_MODEL_DIAGNOSE=claude-sonnet-5-5
AI_MODEL_PARTS=claude-sonnet-5-5
AI_MODEL_EXTRACT=claude-haiku-5-5
PARTS_MAX_SEARCHES_PER_NEED=4
PARTS_MAX_NEEDS_PER_APPRAISAL=8

# eBay (P1, optional)
EBAY_CLIENT_ID=
EBAY_CLIENT_SECRET=
EBAY_MARKETPLACE=EBAY_US
EBAY_PARTS_CATEGORY_ID=      # look up via Taxonomy API; don't guess

# Business defaults
LABOR_RATE=150
CURRENCY=USD
UNITS=imperial               # imperial | metric
REGION=US
SHOP_SUPPLIES_PCT=5
DIAG_HOURS_PER_UNCONFIRMED=0.5
UNCERTAINTY_RESERVE=300
CLEARED_KM_THRESHOLD=160

# OBD
OBD_BLE_EXTRA_SERVICES=      # comma-separated extra service UUIDs

# App
APP_PIN=                     # optional simple gate for dealer pages
SHARE_TTL_DAYS=30
DATABASE_PATH=./data/app.db
```

`config.ts` parses these with zod and exposes a typed `config` object. Invalid config fails fast at startup with a readable message.

---

## 20. Testing strategy

### 20.1 Principles

1. **Test the truth layer hardest.** Parsers, decoders, rules and math are pure functions. They get exhaustive unit tests with golden fixtures.
2. **No network in tests**, ever (`tests/setup.ts` replaces `fetch` with a stub that throws `UnmockedNetworkError`).
3. **Every bug fix adds a failing test first.**
4. **Snapshots only for structured data** (ScanResult, RedFlag[], Estimate), never for big HTML.
5. Each test file states what it protects in a one-line comment at the top.

### 20.2 Commands (MUST exist in `package.json`)

| Command | Does |
|---|---|
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | eslint (next + typescript rules), no warnings allowed in `src/lib` |
| `npm run test` | Vitest unit + integration |
| `npm run test:e2e` | Playwright (builds and starts the app with `AI_MODE=mock NET_MODE=mock`) |
| `npm run check` | typecheck && lint && test (the loop gate; must stay < 90 s) |
| `npm run check:full` | check && test:e2e |
| `npm run screenshots` | Playwright captures every screen × scenario × viewport into `artifacts/screenshots/` |
| `npm run eval:ai` | LIVE AI eval (human-run only; needs a key) |
| `npm run record:fixtures` | LIVE: records real AI diagnosis/parts output for demo scenarios into fixtures (human-run only) |
| `npm run demo:prewarm` | LIVE cache warm for the hero scenario |

### 20.3 Unit tests (Vitest), minimum list

- **guard:** every allowed command passes; every forbidden example in §8.3 throws; fuzz 1,000 random hex strings and assert that none starting with `04` passes.
- **isotp/parse:** every Appendix B transcript; spaces on and off; 11-bit and 29-bit headers; multi-ECU; multi-frame with padding; out-of-order consecutive frame → error; `NO DATA`; negative response; echo still on; `SEARCHING...` prefix; fragmented input (feed char by char).
- **pids:** each formula at 0x00, a mid value and 0xFF/0xFFFF; supported-PID bitmask decode against the Appendix B values (expected lists in §B.4).
- **dtc:** the table in §8.7 + all four letters + `00 00` skipping + count byte handling.
- **monitors:** hero `0101` bytes `00 07 65 25` → catalyst/EVAP/O2 incomplete, O2 heater complete, misfire/fuel/components complete, MIL off, 0 DTCs; plus a diesel case (P1).
- **vin:** check digit for the 4 scenario VINs (valid); a mutated VIN (invalid → flag, not reject); illegal chars rejected.
- **mockEcu round-trip:** for every scenario, `orchestrator(MockTransport(scenario))` → ScanResult equal to the scenario's semantic values.
- **redflags:** thresholds (§11) at boundary −1/0/+1; snapshot per scenario.
- **estimate:** §15.4 worked example exactly; zero findings; missing prices; currency formatting.
- **parts:** taxonomy normalization (synonyms → id); URL verification cases (§14.6); rank ordering; dedupe by part number with dashes/spaces; priceRange math; searchLinks always present when not ok.
- **ai schemas:** fixture diagnoses validate; post-validation rules (§13.4) catch each violation type; part-number regex strips `06K-131-701-AB`-style tokens.
- **copy:** banned-words grep (§16.7); units formatting (15 km → "9 mi").
- **csv:** escaping of commas, quotes and newlines; BOM present; exact header order.

### 20.4 Integration tests

- Route handlers called directly with mock modes: create appraisal → PUT scan (hero) → diagnose → parts → selection → order.csv → share → GET `/r/token` HTML contains key strings ("P0420", "catalytic", the estimate range).
- Cache behavior: the second diagnose call hits `ai_cache` (provider spy called once).
- Provider failure: the Claude provider throws → result `status: 'partial'` with mock/eBay offers plus `providerErrors`.

### 20.5 E2E tests (Playwright)

Projects: `mobile` (Pixel 7 device profile, 412×915) and `desktop` (1280×800).

1. **Hero flow (`cleared-jetta`):** home → new appraisal (odometer 112400) → connect → Use demo car → hero → scan completes < 8 s → findings shows a high red flag containing "9" and "P0420" → diagnosis shows "catalytic" → open the part sheet → add to order → estimate shows totals → order page → CSV download has the header row + ≥1 line → share → open the report in a new page → light theme, contains the summary, no dealer-only text.
2. **Clean car:** no red flags, "Good news" copy, CTA = Create customer report.
3. **Misfire:** two findings merged correctly (P0301 + P0300), driveable "with caution".
4. **No-connect:** error state with the ignition hint, then "Use demo car" works.
5. **Drop mid-scan:** partial results + Reconnect & resume completes.
6. **Unsupported browser:** stub `navigator.bluetooth = undefined` → S2b.
7. **Accessibility:** axe on S0, S4, S5, S6, S8 with 0 serious/critical violations.
8. **Reduced motion:** emulate `prefers-reduced-motion` → the red-flag card has no animation class.
9. **Print:** `page.emulateMedia({ media: 'print' })` on S7/S8 → snapshot key layout facts (VIN visible, table present).

### 20.6 Visual review artifacts (for humans in the morning)

`npm run screenshots` saves `artifacts/screenshots/{screen}-{scenario}-{viewport}.png` for S0–S9 across hero, clean, misfire and error scenarios. Agents MUST regenerate them at the end of each UI task and mention them in `PROGRESS.md`. They are not a pass/fail gate.

### 20.7 Manual hardware checklist (humans, morning; not for agents)

- [ ] BLE adapter shows up in Chrome's picker on the Android phone (app served over HTTPS).
- [ ] Init succeeds; protocol shows CAN; VIN matches the door sticker.
- [ ] Codes match a second scan tool / app (if available).
- [ ] Ignition off → the correct error message. Engine running → live data present.
- [ ] Walk 10 m away → disconnect handled; reconnect works.
- [ ] Full scan < 60 s on a real car.
- [ ] Live AI (`AI_MODE=live`) diagnosis looks sensible for the real car's codes. Parts results have working links.
- [ ] `npm run demo:prewarm` done on the final demo machine.

### 20.8 Definition of Done (every task)

1. Acceptance criteria in `TASKS.md` met.
2. New and changed logic covered by tests; `npm run check` green.
3. For UI tasks: `npm run test:e2e` for the affected flow is green, and screenshots regenerated.
4. No TODOs left without a matching task in `TASKS.md` (add one under "Discovered").
5. `PROGRESS.md` updated; commit made with the task ID.

---

## 21. Performance and reliability budgets

| Metric | Budget |
|---|---|
| Mock scan | < 6 s |
| Real scan (CAN, typical car) | < 60 s |
| Findings render after scan | < 300 ms |
| Diagnosis (live) | < 25 s p50; show the KB fallback at 45 s |
| Parts (live, 4 needs) | < 40 s p50, streamed per need; cached < 1 s |
| Parts (mock) | < 500 ms |
| JS shipped on the customer report | < 150 KB gzipped |
| Lighthouse (mobile) on the customer report | Performance ≥ 85, Accessibility ≥ 95 |

---

## 22. Milestones

Status on 29 Nov. Car-side detail is in `bots/orchestrator.md`; UI work is tracked in GitHub issues and pull requests.

| Milestone | Outcome | Status |
|---|---|---|
| M0 Scaffold | Repo, tooling, `check`, design tokens, empty routed screens | Done |
| M1 OBD core | Guard, ELM327 session, ISO-TP and parsing, decoders, mock car, scenarios, golden tests | Done (orchestrator) |
| M2 Scan + rules | Scan orchestrator, ScanResult, red flags, confidence, enrichment | Done |
| M3 Trust-report backend | Signed reports, four verify states, demo routes, error catalog, `docs/api.md` | Done |
| M4 UI vertical slice | Demo car → scan → findings → signed report + QR → verify page → an edited copy fails | **Next** (frontend team) |
| M5 Real hardware | Web Bluetooth transport, Connect flow, adapter check with the Innova 3210RS | In progress (transport queued; adapter UUIDs needed) |
| M6 Test-drive recorder | Recorder, drive rules, analysis, test-drive screen | In progress (logic); UI not started |
| M7 Support screens | Diagnosis, estimate, customer report, parts order | Backend done; UI not started |
| M8 Polish + submission | Device card, PWA, a11y, README screenshots, Devpost video, AI cache prewarm | Not started |
| M9 Stretch | Before/after comparison, French, Transport Canada recalls, raw-data re-check | Not started |

---

## 23. Demo script (3 minutes) and judge Q&A

### 23.1 Script

| Time | Say / do |
|---|---|
| 0:00 | Hold up the old phone. "This phone was in a drawer. Tonight it got a new job." |
| 0:15 | "Buying a used car means trusting a stranger. The seller says it's fine, and the warning light is off." |
| 0:30 | Plug in (or pick the demo car). Tap **Scan**. |
| 0:50 | Red card: "Codes were cleared 9 miles ago, and the car still remembers P0420. You can't erase that with a scan tool." Pause. |
| 1:10 | "Free apps already read codes and suggest fixes. None of them give the *other* person proof." Tap **Sign report**; the QR appears. |
| 1:25 | A judge scans the QR on their own phone: **"Verified: unchanged since the scan on Nov 29."** "Your phone just checked our signature itself." |
| 1:45 | Open the edited copy (odometer rolled back 40,000 km): **"Changed: this report was edited after signing."** |
| 2:05 | Support, briefly: plain-English diagnosis and what it does to the price ("about $1,135 to fix, expected"). |
| 2:25 | If built: the test-drive clip: "P0420 came back at minute 9." |
| 2:40 | "RepairSolutions2 helps you fix your own car. Trust The Trade-in helps two strangers trust the same car. Old phone, second life." |

Backup plan: if the car or Bluetooth fails, switch to demo mode with `cleared-jetta`. The signing and verify steps are identical. Pre-run the hero scan in history and prewarm the AI cache.

### 23.2 Likely judge questions → answers

- *"Couldn't the seller fake the scan data?"* The signature proves the report hasn't changed since our server signed it, nothing more. Today the server trusts the phone's decoded data; the next step is re-checking the raw adapter responses (P2). We say this up front.
- *"BlueDriver MAX and RepairSolutions2 already do this?"* They help the person holding the phone. BlueDriver MAX costs $199 per device plus $99 a month and feeds dealer software. We make a report someone *else* can check for free, on any phone, with no account, and we never change the car.
- *"Couldn't someone just drive the car to finish the monitors?"* Yes, but the permanent code stays until the monitor passes, and the distance/warm-up counters still show a recent reset. We report facts neutrally.
- *"How accurate is the AI?"* It ranks causes, doesn't decide them. We show likelihood plus how to confirm. Eval: we test 10 known code scenarios with expected causes (show the eval report).
- *"Where do part numbers come from?"* Only from sources the search actually returned. URLs are verified in code, every offer shows source and time, and unverified data is labelled.
- *"Does it work on every car?"* Every CAN car, which in the US means model year 2008+. Older protocols are on the roadmap.
- *"Business model?"* A per-rooftop SaaS for dealers, a free consumer report as top-of-funnel, and parts-supplier affiliate or integration revenue.
- *"Why an old phone?"* Dealers don't need new hardware. Every dealership has a drawer of retired phones, and the adapter costs ~$20.

---

## 24. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Wrong adapter type (classic BT) | Buy a BLE adapter. Demo mode fallback. Clear error copy. |
| Adapter UUID not in our list | Discovery by properties + `OBD_BLE_EXTRA_SERVICES` config. |
| No HTTPS on the phone | Serve through an HTTPS tunnel from the laptop (e.g., cloudflared/ngrok) or deploy. `localhost` is not available on the phone. |
| Venue Wi-Fi flaky | Prewarmed caches + recorded fixtures. Demo mode works offline (PWA shell). |
| AI hallucinated part numbers | Diagnosis can't output part numbers. Parts come only from verified sources (§14.6). |
| Slow live AI on stage | Prewarm. Show the cached result instantly. Stream statuses. |
| Hackathon rules forbid pre-built code or AI agents | **Humans: check the rules before the event.** If needed, run the loop only during the hacking window. |
| Agents drift or overbuild | One task per iteration, strict DoD, `DECISIONS.md` log, scope lock in §4. |
| Clone ELM327 quirks | Tolerant init (accept `?`), retries, raw log in dev for debugging. |
| The Innova 3210RS may not be Bluetooth LE | Test on day one with nRF Connect (no pairing, note the service UUIDs). Backup: Veepeak BLE or OBDLink CX. |
| A judge asks whether the report proves the car is honest | It proves the report wasn't edited after signing. Say the limit first (§23.2). |
| Signing key changes between rehearsal and stage | Keep one key on the demo laptop (`REPORT_SIGNING_KEY` or `./data/report-signing-key.pem`); `db:reset` keeps it. |

---

## 25. Morning hand-off checklist (for humans)

1. `git log --oneline | head -50`: see what was built.
2. Read `PROGRESS.md` (latest entries), `BLOCKED.md` and `DECISIONS.md`.
3. `npm run check:full`: everything green?
4. Open `artifacts/screenshots/`: do the screens look right? Note fixes as new tasks.
5. `npm run dev`, then click through demo mode on your phone (through the tunnel).
6. Put in an API key, set `AI_MODE=live`, run `npm run eval:ai` and `npm run record:fixtures` (scripts in §13.6–13.7).
7. Do the manual hardware checklist (§20.7) with a real car.
8. Rehearse the demo script twice and time it.

---

## 26. Glossary

- **OBD-II:** standard on-board diagnostics port and protocol in cars (US 1996+).
- **ELM327:** the common adapter chip/command set that translates text commands to OBD-II.
- **PID:** parameter ID, a specific data item (e.g., RPM).
- **DTC:** diagnostic trouble code (e.g., P0420).
- **Stored / pending / permanent DTC:** confirmed fault / suspected fault still being verified / emissions fault memory that a scan tool can't erase (US model year 2010+).
- **MIL:** malfunction indicator lamp (check-engine light).
- **Readiness monitors:** self-tests the car runs while driving. "Incomplete" after a reset.
- **Freeze frame:** a snapshot of conditions when a fault was recorded.
- **Recon:** reconditioning, i.e. fixing a used car before resale.
- **OEM:** original equipment manufacturer part.
- **CARB:** California Air Resources Board. Some states require CARB-approved catalytic converters.

---

## Appendix A: DTC knowledge-base seed (`kb/dtc.json`)

Generic SAE J2012-style descriptions. Wording varies slightly between sources; meaning must match. `system` ∈ {fuel-air, ignition, emissions, evap, cooling, sensors, idle, electrical, transmission, network, computer}. `severity` = default urgency.

| Code | Description | System | Default urgency | Common causes (seed for KB; AI refines per vehicle) |
|---|---|---|---|---|
| P0010 | "A" Camshaft Position Actuator Circuit (Bank 1) | sensors | soon | VVT solenoid, wiring, oil level/condition |
| P0011 | "A" Camshaft Position – Timing Over-Advanced or System Performance (Bank 1) | sensors | soon | oil condition/level, VVT solenoid, timing chain stretch |
| P0016 | Crankshaft Position – Camshaft Position Correlation (Bank 1 Sensor A) | sensors | soon | timing chain stretch, cam/crank sensor, VVT |
| P0087 | Fuel Rail/System Pressure – Too Low | fuel-air | soon | fuel pump, filter, pressure sensor |
| P0101 | Mass or Volume Air Flow Circuit Range/Performance | fuel-air | monitor | dirty MAF, intake leak, air filter |
| P0102 | Mass or Volume Air Flow Circuit Low Input | fuel-air | soon | MAF sensor, wiring/connector |
| P0113 | Intake Air Temperature Sensor 1 Circuit High | sensors | monitor | IAT sensor, open circuit |
| P0117 | Engine Coolant Temperature Sensor 1 Circuit Low | cooling | soon | ECT sensor, wiring short |
| P0118 | Engine Coolant Temperature Sensor 1 Circuit High | cooling | soon | ECT sensor, open circuit |
| P0121 | Throttle/Pedal Position Sensor/Switch "A" Circuit Range/Performance | sensors | soon | TPS, throttle body |
| P0128 | Coolant Thermostat (Coolant Temperature Below Thermostat Regulating Temperature) | cooling | monitor | thermostat stuck open, ECT sensor, low coolant |
| P0131 | O2 Sensor Circuit Low Voltage (Bank 1 Sensor 1) | emissions | monitor | upstream O2 sensor, exhaust leak, wiring |
| P0133 | O2 Sensor Circuit Slow Response (Bank 1 Sensor 1) | emissions | monitor | aging upstream O2 sensor, exhaust leak |
| P0135 | O2 Sensor Heater Circuit (Bank 1 Sensor 1) | emissions | monitor | O2 sensor heater, fuse, wiring |
| P0141 | O2 Sensor Heater Circuit (Bank 1 Sensor 2) | emissions | monitor | downstream O2 sensor heater, wiring |
| P0171 | System Too Lean (Bank 1) | fuel-air | soon | vacuum leak, dirty MAF, weak fuel pump/filter, injectors |
| P0172 | System Too Rich (Bank 1) | fuel-air | soon | leaking injector, MAF, high fuel pressure |
| P0174 | System Too Lean (Bank 2) | fuel-air | soon | vacuum leak, MAF, fuel delivery |
| P0175 | System Too Rich (Bank 2) | fuel-air | soon | injector, MAF, fuel pressure |
| P0300 | Random/Multiple Cylinder Misfire Detected | ignition | safety | plugs, coils, vacuum leak, fuel delivery |
| P0301–P0308 | Cylinder 1–8 Misfire Detected | ignition | safety | coil, plug, injector, compression |
| P0325 | Knock Sensor 1 Circuit (Bank 1 or Single Sensor) | sensors | monitor | knock sensor, wiring |
| P0335 | Crankshaft Position Sensor "A" Circuit | sensors | safety | crank sensor, wiring, reluctor |
| P0340 | Camshaft Position Sensor "A" Circuit (Bank 1 or Single Sensor) | sensors | soon | cam sensor, wiring |
| P0401 | Exhaust Gas Recirculation "A" Flow Insufficient Detected | emissions | monitor | clogged EGR passages, EGR valve |
| P0411 | Secondary Air Injection System Incorrect Flow Detected | emissions | monitor | air pump, check valve, hoses |
| P0420 | Catalyst System Efficiency Below Threshold (Bank 1) | emissions | monitor | catalytic converter, downstream O2 sensor, exhaust leak, misfire history |
| P0430 | Catalyst System Efficiency Below Threshold (Bank 2) | emissions | monitor | same as P0420 for bank 2 |
| P0440 | Evaporative Emission System Malfunction | evap | monitor | EVAP leak, purge/vent valve |
| P0441 | Evaporative Emission System Incorrect Purge Flow | evap | monitor | purge valve, hoses |
| P0442 | Evaporative Emission System Leak Detected (Small Leak) | evap | monitor | gas cap, EVAP hose, purge/vent valve, canister |
| P0446 | Evaporative Emission System Vent Control Circuit | evap | monitor | vent valve, wiring |
| P0455 | Evaporative Emission System Leak Detected (Large Leak) | evap | monitor | gas cap missing/loose, disconnected hose |
| P0456 | Evaporative Emission System Leak Detected (Very Small Leak) | evap | monitor | gas cap seal, small hose crack |
| P0500 | Vehicle Speed Sensor "A" | sensors | soon | VSS, wheel speed sensor, wiring |
| P0505 | Idle Air Control System | idle | monitor | IAC valve, dirty throttle body |
| P0506 | Idle Air Control System RPM Lower Than Expected | idle | monitor | dirty throttle body, vacuum leak |
| P0507 | Idle Air Control System RPM Higher Than Expected | idle | monitor | vacuum leak, throttle body |
| P0562 | System Voltage Low | electrical | soon | alternator, battery, connections |
| P0563 | System Voltage High | electrical | soon | voltage regulator/alternator |
| P0606 | Control Module Processor | computer | soon | ECM fault, power/ground issues |
| P0700 | Transmission Control System (MIL Request) | transmission | soon | informational; read TCM codes |
| P0715 | Input/Turbine Speed Sensor "A" Circuit | transmission | soon | sensor, wiring |
| P0740 | Torque Converter Clutch Solenoid Circuit/Open | transmission | soon | TCC solenoid, wiring, fluid |
| P0741 | Torque Converter Clutch Solenoid Circuit Performance/Stuck Off | transmission | soon | TCC solenoid, fluid, converter |
| U0100 | Lost Communication With ECM/PCM "A" | network | safety | wiring/connector, power/ground, ECM |
| U0101 | Lost Communication With TCM | network | soon | wiring, TCM power |
| U0121 | Lost Communication With Anti-Lock Brake System (ABS) Control Module | network | soon | wiring, ABS module |

Each KB entry in JSON: `{ "code", "description", "system", "urgency", "commonCauses": [...], "relatedCodes": [...] }`. A test asserts that every code in this table exists in `kb/dtc.json` with a non-empty description.

---

## Appendix B: Golden ELM327 transcripts (`tests/fixtures/raw/*.txt`)

Format: lines starting with `>` are what we send; the lines below are what the adapter returns before the next prompt. Echo off, linefeeds off, spaces on, headers on, CAN 11-bit 500k.

### B.1 Hero: `cleared-jetta.txt`

```
>ATZ
ELM327 v1.5
>ATE0
OK
>ATL0
OK
>ATS1
OK
>ATH1
OK
>ATSP0
OK
>ATAT1
OK
>0100
SEARCHING...
7E8 06 41 00 BE 3F A8 13
>ATDPN
A6
>ATRV
14.1V
>0120
7E8 06 41 20 80 01 80 01
>0140
7E8 06 41 40 40 0C 00 00
>0902
7E8 10 14 49 02 01 33 56 57
7E8 21 44 31 37 41 4A 39 45
7E8 22 4D 33 35 39 36 32 33
>0101
7E8 06 41 01 00 07 65 25
>03
7E8 02 43 00
>07
7E8 02 47 00
>0A
7E8 04 4A 01 04 20
>0121
7E8 04 41 21 00 00
>0130
7E8 03 41 30 02
>0131
7E8 04 41 31 00 0F
>014D
7E8 04 41 4D 00 00
>014E
7E8 04 41 4E 00 19
>020200
7E8 05 42 02 00 00 00
>0105
7E8 03 41 05 7B
>010C
7E8 04 41 0C 0A A0
>010D
7E8 03 41 0D 00
>0142
7E8 04 41 42 37 0A
>01A6
NO DATA
```

Expected decode: VIN `3VWD17AJ9EM359623` (check digit valid); MIL off, 0 DTCs; monitors catalyst/EVAP/O2 sensor incomplete, O2 heater complete; permanent P0420; since cleared 15 km, 2 warm-ups, 25 min; coolant 83 °C; 680 rpm; 0 km/h; module 14.09 V; odometer unsupported.

### B.2 `misfire-f150` (excerpts)

```
>0902
7E8 10 14 49 02 01 31 46 54
7E8 21 46 57 31 45 46 58 43
7E8 22 46 41 32 37 34 33 31
>03
7E8 06 43 02 03 01 03 00
7E9 02 43 00
>07
7E8 04 47 01 03 01
7E9 02 47 00
>020200
7E8 05 42 02 00 03 01
>020C00
7E8 05 42 0C 00 1C E8
>020500
7E8 04 42 05 00 82
>020D00
7E8 04 42 0D 00 38
>020400
7E8 04 42 04 00 6B
```

Expected: VIN `1FTFW1EFXCFA27431`; stored P0301, P0300 (from 7E8); pending P0301; freeze frame P0301 @ 1850 rpm, 90 °C, 56 km/h, ≈42 % load; 7E9 contributes no codes.

### B.3 `lean-camry` codes + `clean-civic` VIN/odometer

```
>03
7E8 06 43 02 01 71 04 42
>0902
7E8 10 14 49 02 01 32 48 47
7E8 21 46 43 32 46 35 35 48
7E8 22 48 35 31 32 33 34 35
>01A6
7E8 06 41 A6 00 0E 3E 2C
```

Expected: P0171, P0442; Civic VIN `2HGFC2F55HH512345`; odometer 93,342.0 km. (The Camry VIN is `4T1BF1FK8FU918274`, frames: `7E8 10 14 49 02 01 34 54 31` / `7E8 21 42 46 31 46 4B 38 46` / `7E8 22 55 39 31 38 32 37 34`.)

### B.4 Parser edge cases

```
# three DTCs, multi-frame with padding → P0301, P0300, P0171
7E8 10 08 43 03 03 01 03 00
7E8 21 01 71 00 00 00 00 00

# two ECUs answer 0100
7E8 06 41 00 BE 3F A8 13
7E9 06 41 00 98 18 80 11

# ECU without permanent-DTC support → NegativeResponseError(0x0A, 0x11) → treat as unsupported
7E8 03 7F 0A 11

# spaces off (ATS0) version of hero 0101 → must decode identically to "7E8 06 41 01 00 07 65 25"
7E806410100076525

# ignition off
UNABLE TO CONNECT

# 29-bit header single frame (protocol 7)
18 DA F1 10 06 41 00 BE 3F A8 13
```

Supported-PID expectations: `41 00 BE 3F A8 13` → `01 03 04 05 06 07 0B 0C 0D 0E 0F 10 11 13 15 1C 1F 20`; `41 20 80 01 80 01` → `21 30 31 40`; `41 40 40 0C 00 00` → `42 4D 4E`.

---

## Appendix C: Example AI outputs (shape reference; values illustrative)

### C.1 Diagnosis (hero, abbreviated)

```json
{
  "summaryForDealer": "Codes were cleared ~9 mi ago; permanent P0420 indicates the catalyst efficiency fault was likely not repaired. Expect catalytic converter replacement; confirm downstream O2 sensor first.",
  "summaryForCustomer": "Your car's computer still remembers a problem with the part that cleans the exhaust. Most likely the catalytic converter is worn, which is common at this mileage.",
  "findings": [{
    "code": "P0420", "kinds": ["permanent"],
    "title": "Catalyst System Efficiency Below Threshold (Bank 1)",
    "plainEnglish": "The catalytic converter cleans the exhaust. The car measured that it isn't cleaning as well as it should.",
    "urgency": "monitor", "driveable": "yes",
    "causes": [
      { "id": "worn-cat", "title": "Worn catalytic converter", "likelihood": "high",
        "why": "Common on this engine above 100k miles; permanent code survived a recent reset.",
        "confirmBy": ["Compare upstream vs downstream O2 sensor activity with a scan tool", "Check for exhaust leaks ahead of the downstream sensor"],
        "repair": "Replace catalytic converter (bank 1)",
        "parts": [{ "partType": "Catalytic converter", "position": "Bank 1", "qty": 1, "oemPreferred": false, "notes": "CARB-compliant required in CARB states" }],
        "laborHours": { "low": 1.5, "high": 2.5 } },
      { "id": "o2-downstream", "title": "Faulty downstream oxygen sensor", "likelihood": "medium",
        "why": "A lazy rear sensor can mimic a bad catalyst.",
        "confirmBy": ["Check sensor voltage switching at steady 2500 rpm"],
        "repair": "Replace downstream O2 sensor",
        "parts": [{ "partType": "Downstream oxygen sensor", "position": "Bank 1 Sensor 2", "qty": 1, "oemPreferred": true }],
        "laborHours": { "low": 0.5, "high": 1.0 } },
      { "id": "exhaust-leak", "title": "Exhaust leak before the rear sensor", "likelihood": "low",
        "why": "Leaks let in outside air and skew readings.",
        "confirmBy": ["Smoke test exhaust", "Listen for ticking at cold start"],
        "repair": "Repair exhaust leak / replace gasket",
        "parts": [{ "partType": "Exhaust gasket", "qty": 1, "oemPreferred": false }],
        "laborHours": { "low": 0.5, "high": 1.5 } }
    ],
    "relatedCodes": ["P0430", "P0137", "P0141"]
  }],
  "generalNotes": ["Re-scan after a 50-mile mixed drive so the unfinished self-tests can complete."],
  "disclaimer": "Based on read-only scan data. Confirm with a hands-on inspection before repairs."
}
```

### C.2 PartsResult (mock, one need)

```json
{
  "needKey": "P0420:worn-cat:catalytic-converter:Bank 1",
  "partType": { "id": "catalytic-converter", "name": "Catalytic converter" },
  "position": "Bank 1", "qty": 1,
  "recommended": { "title": "Direct-fit catalytic converter (fixture)", "brand": "FixtureCat",
    "partNumber": "FX-CAT-1418", "partNumberNormalized": "FXCAT1418", "kind": "aftermarket",
    "price": { "amount": 520, "currency": "USD" }, "supplier": "AutoParts Store (fixture)",
    "url": "https://example.com/fixture/cat-1418", "retrievedAt": "2026-11-28T02:14:00Z",
    "fitment": "likely", "fitmentReason": "Fixture listing for 2014 Jetta 1.8T", "source": "mock", "verified": true },
  "alternatives": [
    { "title": "Genuine OEM catalytic converter (fixture)", "partNumber": "FX-06K131701", "kind": "oem",
      "price": { "amount": 1450, "currency": "USD" }, "supplier": "OEM Dealer Parts (fixture)",
      "url": "https://example.com/fixture/oem-06k131701", "retrievedAt": "2026-11-28T02:14:00Z",
      "fitment": "confirmed", "fitmentReason": "Fixture OEM catalog match", "source": "mock", "verified": true }
  ],
  "priceRange": { "low": 520, "high": 1450, "currency": "USD" },
  "status": "ok", "searchLinks": [], "providerErrors": [], "retrievedAt": "2026-11-28T02:14:00Z"
}
```

Fixture catalog must also include: downstream O2 sensor $95 (OEM) and $48 (aftermarket) for the Jetta; ignition coil + spark plugs for the F-150; MAF sensor, intake/PCV hose, gas cap and EVAP purge valve for the Camry. Prices are plausible but **fixture-labelled**.

---

## Appendix D: Sources for pitch facts

Use these on the pitch slide (with attribution). Re-check before presenting.

- Kelley Blue Book / vAuto data: 28 % of reconditioning estimates miss actual reconditioning costs by $750. https://b2b.kbb.com/resources/consistent-and-connected-appraisals-a-pathway-to-profitability-and-trust/
- 88 % of dealers cite higher reconditioning costs because of missed mechanical issues. https://www.autosuccessonline.com/?p=71660
- Most dealers inspect tires, paint and glass at appraisal, but not mechanical systems. https://www.autoremarketing.com/?p=74652
- Consumers have a vehicle value but don't know how the dealer arrived at it. https://www.cbtnews.com/addressing-vehicle-trade-in-pain-points-building-trust-with-education-micah-tindor/
- Used-vehicle acquisition and trade-in traffic named the most strategic dealer priorities for 2026 (Cars Commerce). https://www.cbtnews.com/cars-commerce-on-dealer-priorities-brian-kramer/
- NADA members report ~65.6 % of used inventory comes from trade-ins. https://www.cbtnews.com/?p=116671
- NHTSA vPIC API (VIN decode): https://vpic.nhtsa.dot.gov/api/
- NHTSA recalls by make/model/year (not per VIN): https://api.nhtsa.gov/recalls/recallsByVehicle
- Web Bluetooth (Chrome): https://developer.chrome.com/docs/capabilities/bluetooth
- Claude web search tool: https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool
- eBay Browse API `compatibility_filter`: https://developer.ebay.com/api-docs/buy/browse/resources/item_summary/methods/search
- ELM327-emulator (dev tool, CC-BY-NC-SA): https://github.com/Ircama/ELM327-emulator
