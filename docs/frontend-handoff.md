# Frontend handoff

Last updated 2026-11-29. This file is for the frontend team and any coding agent working on the UI. It summarises what has been decided, what already exists, and what to build next.

Read in this order: `CLAUDE.md`, `AGENTS.md` (rules that must never be broken), this file, `docs/api.md` (every route, field and error code), `docs/scan-format.md`, `docs/signed-report.md`, then `docs/design.md` (the Apple dark-mode design system, which replaces the visual design in PLAN.md §16) and PLAN.md §16 (screens and behaviour). PLAN.md is large: list its headings with `grep -n "^##" PLAN.md` and read only the sections you need.

## 1. What we're building now

Trust The Trade-in (formerly Vouch and Trade-in Truth) turns an old Android phone and a cheap Bluetooth OBD-II adapter into a read-only car scanner for used-car deals.

**Direction changed on 28 Nov.** Free apps (RepairSolutions2, FIXD, BlueDriver) already explain codes and link parts, and BlueDriver MAX and AppraisalPRO already sell dealer trade-in scans. So we no longer lead with diagnosis. The pitch is:

> "RepairSolutions2 helps you fix your own car. Trust The Trade-in helps two strangers trust the same car."

Build order for the product:

1. **Build first: a scan report that can't be faked.** After a scan, the app creates a signed report tied to the VIN read from the car's computer. A QR code opens a page that says "Verified: unchanged since the scan on Nov 28". An edited copy fails.
2. **If time: test-drive recorder.** The phone rides along and turns the drive into plain findings.
3. **Stretch: before/after repair proof.** Compare two scans of the same car.
4. **Bonus: Canada-first.** CAD, kilometres, French (customer report only, if at all). Judges are likely Canadian (BC Hacks).

What stays: plug in, scan, red flags (the "codes cleared 9 miles ago" reveal opens the demo). AI diagnosis and parts are support only: plain-English explanations and what a problem does to the price. Everything stays read-only.

## 2. Hackathon constraints

- **Deadline:** not written down anywhere we have. The kick-off slide said "Closes in 1d 10h 54m". Check Devpost for the exact time and time zone.
- **Devpost needs:** description and theme fit (AFTERLIFE, "give old tech a second life"), a GitHub repo judges can open, technologies used, screenshots or a video, team members and what each did.
- **The repo review checks:** a README with screenshots, no secrets, clean folders, readable code, and error handling when the AI or an API fails.
- **Rule:** no code written before kick-off; libraries and tools are fine.

## 3. Who owns what

| Area | Owner | Paths |
|---|---|---|
| UI | Frontend team | Pages and layouts in `src/app` (not `src/app/api`), `src/components`, `src/styles`, Playwright tests |
| Server | Backend (Claude Code) | `src/app/api`, `src/lib/{db,ai,enrich,parts,report,estimate,order,rules,errors,demo}`, `kb/` |
| Car side | Overnight bots | `src/lib/{obd,sim,scan}`: OBD parsing, mock car, scan orchestrator, Web Bluetooth transport |

- **Work on branch** `claude/hackathon-frontend-setup-4tr7zv` (pushed to GitHub). `main` is the humans' branch; the bots use `overnight`.
- **UI backlog:** `tasks/frontend/` (24 task files). Section 6 below sets their priority; where they disagree, this file wins.
- **Commit format:** `<type>: <summary>` plus `What:`, `Why:` and `Test:` lines (see README). Write "not tested" when you didn't test.

## 4. What already exists

- **App:** Next.js 15 App Router, TypeScript strict, Tailwind, zod, Vitest. `npm run check` runs typecheck, lint and tests; `npm run build` must pass.
- **Design tokens:** `src/styles/tokens.css` (PLAN §16.2) and `src/styles/globals.css`. Fonts are self-hosted: Inter (UI), JetBrains Mono (codes, VIN, part numbers), Silkscreen (logo and hero numbers only).
- **Pages that work (demo mode):** `/`, `/appraisal/new`, `/r/[token]`, `/appraisal/[id]/{connect,scan,findings,diagnosis,estimate,order,drive}` (the signed report and QR code are on findings, and so is the form for typing in a vehicle the VIN can't identify), `/verify/[reportId]`, `/verify` (check a copy), `/settings` (device card only), `/reference` (fault codes and self-test guidance; `public/sw.js` keeps only this page for offline use).
- **Test drive:** `/appraisal/[id]/drive` (linked from findings) records the scripted demo drives of the Jetta and Civic and shows the findings. Results aren't saved, and real cars aren't supported yet. An optional camera preview sits above the live values (`drive/CameraPreview.tsx`); it needs HTTPS or localhost, and no footage is recorded, saved or sent.
- **Shared components:** `src/components` (`api.ts` for calls and errors, `ui.tsx`, `format.ts`, `ShareReport`, `QrCode`, `ReportFacts`, `VerifyBanner`). Reuse them for new screens.
- **Bluetooth:** `src/lib/obd/transports/webbluetooth.ts` and the scan screen. A full scan has run on one real car; drop and reconnect are tested against a fake adapter only (README, "Scanning a real car").
- **Not built yet:** Playwright tests.
- **Helpers you can import:**
  - `src/lib/units.ts` and `src/lib/money.ts`: formatting
  - `src/lib/config.ts`: server config only
  - `src/lib/report/verifyBrowser.ts`: `verifyReportInBrowser(payload, signature, jwk)` for the browser-side check
- **Libraries already installed:** `qrcode` (QR codes) and `lucide-react` (icons). No component library: hand-build the small set in §16.5.
- **Skills for Claude Code** in `.claude/skills/`: `web-design-guidelines` (UI and accessibility review), `vercel-react-best-practices`, `webapp-testing`.

## 5. Backend status: what you can call

The backend is finished for the frontend's needs. `docs/api.md` is the full reference: every route, request, response, nullable field and error code, with curl examples. Everything is one Next.js app, so the base URL is `/api` on the same server and no CORS is needed. Errors always look like `{ "error": { "code", "message", "action" } }`; build error screens from `src/lib/errors/catalog.ts`, never from your own strings. If `APP_PIN` is set, call `POST /api/pin {pin}` once and a cookie unlocks the dealer routes. Report, verify and demo routes are public.

The main routes:

| Purpose | Route |
|---|---|
| Create appraisal | `POST /api/appraisals {userOdometerKm, customerFirstName?, baseValueCents?, region?}` → `{id}` |
| List appraisals | `GET /api/appraisals` → `{appraisals:[…]}` |
| Get appraisal | `GET /api/appraisals/:id` (vehicle, scan, redFlags, recalls, diagnosis, parts, estimate, order) |
| Save scan | `PUT /api/appraisals/:id/scan` with a ScanResult → `{redFlags, vehicle, recalls, notices}` |
| Hand-typed vehicle | `PUT /api/appraisals/:id/vehicle` |
| VIN decode, recalls | `POST /api/vin {vin}`, `POST /api/recalls {make, model, year}` |
| AI diagnosis (support) | `POST /api/appraisals/:id/diagnose` → `{source: "ai" \| "fixture" \| "kb-fallback", notice, diagnosis, …}` |
| Parts, estimate, order | `POST …/parts`, `PUT …/selection`, `GET …/order.csv` |
| Customer share link | `POST /api/appraisals/:id/share {showOffer?}` → `{url: "/r/<token>"}`; `GET /api/report/:token`; `DELETE /api/share/:token` |
| **Signed report** | `POST /api/appraisals/:id/report` → `{reportId, url: "/verify/<reportId>", payload, signature, kid}` |
| Fetch a signed report | `GET /api/reports/:reportId` → `{payload, signature, kid}` |
| Public key | `GET /api/report-key` → `{kid, alg: "ES256", jwk}` |
| Check an uploaded copy | `POST /api/reports/verify {payload, signature, kid}` → `{status, valid, reason}` |
| **Verify by ID** (the QR page) | `GET /api/reports/:reportId/verify` → `{status, reason, message, report?, questions}`, always HTTP 200 |
| Scan progress | `PUT /api/appraisals/:id/scan-status {status: "scanning" \| "scan_failed", error?}` |
| Demo scenarios | `GET /api/demo/scenarios`, `GET /api/demo/scenarios/:id/scan` → `{demo, notice, scan, failure}` |
| Demo appraisal in one call | `POST /api/demo/appraisals {scenarioId}` → `{id}` |
| Valid and edited report | `POST /api/demo/report-examples {scenarioId?}` → `{valid, tampered}` (label the second "an edited copy" on screen) |

**Verify `status` is exactly one of four values**, one per UI state:

| `status` | Show |
|---|---|
| `verified` | Verified: unchanged since the scan on {date} |
| `modified` | Changed: this report was edited after signing |
| `not_found` | Report not found |
| `unable_to_verify` | Unable to verify |

`checkReportInBrowser()` in `src/lib/report/` gives the same four answers on the device.

**Red flags work now.** PUT scan, GET appraisal and signed reports carry `redFlags`, `confidence` (High/Medium/Low with a "why") and a `headline`. The hero demo gets "Codes cleared 9 mi ago. P0420 still in permanent memory…". The rules are in `src/lib/rules` and also run in the browser, if you want instant results before the server answers. An incomplete scan caps confidence at Medium.

**Demo scenarios** (in `src/lib/demo/scenarios`, all labelled demo data):
- `cleared-jetta`: the hero
- `misfire-f150`
- `lean-camry`
- `clean-civic`: no codes
- `incomplete-scan`
- `failed-scan`: no scan, just an error

**Dev data:** `npm run db:reset` deletes the local database. It keeps the signing key, so old reports still verify.

## 6. What to build, in order

**P0: the demo path (build this first, in demo mode, no car needed)**

1. **A minimal component set** from §16.5: `AppShell`, `Button`/`BigButton`, `Card`, `SeverityBadge` (icon, label and colour), `CodeChip`, `VinDisplay`, `StepList`, `MonitorGrid`, `StatTile`, `EmptyState`, `ErrorState` (with "Use demo car"), `Toast`, `QrCode`. Add others when a screen needs them.
2. **Home (S0) and New appraisal (S1).**
3. **Connect (S2).**
   - "Use demo car" opens the scenario picker (from `GET /api/demo/scenarios`). The hero card is "Looks perfect… or is it?".
   - "Connect adapter" can be a stub until the Web Bluetooth transport exists.
   - Show the unsupported-browser screen (S2b) when `navigator.bluetooth` is missing.
4. **Scan (S3):** the animated eight-step list, a pixel counter and live "discovery" chips. In demo mode, fetch the scenario's scan and save it, or use `POST /api/demo/appraisals`.
5. **Findings (S4):** red flags first (large hero card: "9 MILES" plus evidence), then codes, self-tests, live data and recalls, plus the confidence badge.
6. **Signed report and QR code:**
   - A button calls `POST /api/appraisals/:id/report`.
   - Show the QR code for the returned `url`, with a link to copy.
7. **Verify page `/verify/[reportId]`** (new). It must be public, light theme (`.report-light`) and mobile-first.
   - Fetch the report and the public key, run `verifyReportInBrowser`, and also call the server check.
   - Show one of four states: **Verified: unchanged since the scan on {date}**, **Changed: this report was edited after signing**, **Report not found**, **Unable to verify**.
   - Then show the report: VIN, scan time, odometer, codes, self-tests, reset evidence, red flags.
8. **"Check a copy" page:** upload or paste a report file and call `POST /api/reports/verify`. On stage, `/api/demo/report-examples` gives you a tampered copy to show it failing.
9. **"Running on a {phone model}" device card** (S9, from Settings). It's part of the theme pitch, so it isn't optional.
10. **Loading, empty, error, partial, offline and reduced-motion states on every screen above** (§16.8).

**P1: support screens (cut these first if time runs short)**

Diagnosis (S5) as plain English plus price impact, Estimate (S6), customer report `/r/[token]` (S8), Parts order (S7).

**P2: only after P0 and P1 work**

- An "Adapter check" debug screen for the real adapter.
- The test-drive recorder.
- The before/after scan comparison.
- French for the customer report.
- PWA install: manifest and icons.

## 7. Rules for every screen (from AGENTS.md and PLAN §16)

- **Mobile first** at 390×844. Desktop gets a centred 720 px column.
- **Themes:** the dealer app is dark; the customer report and verify page are light (`.report-light`).
- **Severity is never shown by colour alone:** always icon plus text plus colour. Text contrast meets WCAG AA.
- **Every control** is at least 44×44 px, has a visible focus ring (`2px solid var(--peach)`) and an accessible name.
- **Neutral wording about cleared codes.** A battery disconnect also resets them. Never use: tampered, fraud, hiding, lied, scam.
- **Demo data is always visibly labelled** as demo data.
- **Respect `prefers-reduced-motion`.**
- **Never invent part numbers, prices or URLs** in the UI; show what the API returns, including its source and time.
- **Web Bluetooth and the browser-side signature check need HTTPS** (localhost is fine in dev).

## 8. Hardware and the live demo

- **Adapter:** Innova 3210RS ($79.99 at PartSource). It's not confirmed to be Bluetooth LE. Test it on day one:
  - nRF Connect must see it without pairing.
  - Screenshot its service and characteristic IDs (UUIDs); the Web Bluetooth code needs them.
  - Backups: Veepeak BLE or OBDLink CX.
- **Phone:** any Android with Chrome. iPhones can't use Web Bluetooth, so they get demo mode.
- **Car:** model year 2008 or newer, ideally with the check-engine light on.
- **Serving the app:** on stage the laptop serves it to the phone over HTTPS.
- **Live data tab (issue #69):** the scan reads RPM, coolant and so on once, so the findings stats are a snapshot.
  For gauges that move when someone revs the engine, keep the scan's transport connected and call
  `streamLiveData({ transport, supportedPids: scan.supportedPids, signal, onSample })` from `src/lib/scan/live.ts`.
  Each `sample.values` holds only the fields read that round (RPM, speed, throttle and load every round; coolant
  and voltage every 5th), so keep the last value of each field on screen. Abort the signal when the tab closes. It
  ends with `endedBy: "disconnected"` if Bluetooth drops, and `"unsupported"` if the car reports no live PIDs.
  Don't run it at the same time as a scan or the test-drive recorder: they share one adapter.

## 9. Open questions and risks

- **Trust chain:** a seller's phone could send made-up data and still get a signed report. The signature proves the report wasn't changed after our server got it, nothing more. Say this on stage.
- **Kick-off time** and the hackathon's rule on AI agents: confirm both on Devpost.
- **Team:** who takes each role (Hardware & testing, App & design, AI & parts, Pitch & research).
- **Pitch claims:** permanent codes may only be required from about model year 2010, so check before saying "any car since 2008". Use one sourced price line for competitors.
- **Car side** (OBD parsing, mock car, scan orchestrator, Web Bluetooth) is still owned by the bots, which keep failing those tasks. If it isn't ready by the demo, the demo runs in demo mode.

## 10. Links

- Team checklist doc (research, competitors, ideas, submission checklist): https://claude.ai/artifact/8jj8Cj8yQWoWXonAHMod4P
- Obsidian vault: the "Claude" folder holds status, decisions and open questions, kept by the vault keeper session on Roman's PC.
