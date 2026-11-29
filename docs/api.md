# API reference

Everything the frontend calls. The server is the same Next.js app (route handlers in `src/app/api`), so the
base URL is **`/api`** on the page's own origin: use relative URLs like `fetch("/api/appraisals")`. No CORS,
no API keys in the browser.

For the scan payload itself (what each field means and which OBD request fills it) see
[scan-format.md](scan-format.md). For what a signed report proves see [signed-report.md](signed-report.md).

## Conventions

- **JSON in, JSON out.** Send `content-type: application/json`. Every response has `cache-control: no-store`.
- **Units.** Distances are always **km** and temperatures °C in data. Copy the server writes (red-flag titles,
  headlines) is already in the configured unit (`UNITS=imperial|metric`, e.g. "9 miles"). Money: `baseValueCents`
  is integer cents; estimate and order amounts are currency units (e.g. `1135` = $1,135.00) in `currency`.
- **Times** are ISO-8601 UTC strings.
- **Nullable vs optional.** `T | null` fields are always present; `field?` may be missing.
- **Errors** always look like this, with the HTTP status from the error catalog:

  ```json
  { "error": { "code": "not_found", "message": "Appraisal not found.", "action": "Go back and open it again from the list." } }
  ```

  `message` is safe to show as is; `action` is the suggested next step. Codes, statuses and copy live in one
  place, `src/lib/errors/catalog.ts` (see [Error codes](#error-codes)). Any route can also answer
  `500 internal_error` or `500 stored_data_invalid`, and any route with a body can answer `400 invalid_json`
  or `400 invalid_request` (the message then lists the invalid fields).

## The PIN gate

If `APP_PIN` is set in the server's environment, **dealer routes** need the PIN; public routes never do.

- `GET /api/pin` → `{ required: boolean }`. Show the PIN screen only when `required` is true.
- `POST /api/pin { pin }` → `204` and an HttpOnly `app_pin` cookie (12 h), so later requests (and plain links
  like the CSV download) pass. Wrong PIN → `401 pin_invalid`. With no `APP_PIN` set it answers `204` and sets nothing.
- Or send the header `x-app-pin: <pin>` on each request.
- Without it a dealer route answers `401 pin_required`: send the user to the PIN screen.

Public (no PIN): `/api/pin`, `/api/report/:token` (and its `/explain`), `/api/reports/**`, `/api/handover/:sessionId`, `/api/report-key`, `/api/demo/**` (except `POST /api/demo/reset`, which deletes data).

## Types to import

Pure modules (safe in client components, can be imported as values):

| Import | From |
|---|---|
| `ScanResult`, `ScanResultSchema`, `Dtc`, `MonitorName`, `MonitorState` | `@/lib/scan/types` |
| `RedFlag`, `RedFlagSchema`, `RedFlagId`, `Severity`, `RED_FLAG_IDS` | `@/lib/rules/types` |
| `evaluate()`, `scanHeadline()`, `Headline`, `THRESHOLDS` (run the rules in the browser for instant UI) | `@/lib/rules/redflags` |
| `tradeInConfidence()`, `confidenceForScan()`, `TradeInConfidence`, `ConfidenceLevel` | `@/lib/rules/confidence` |
| `COPY`, `FLAG_COPY`, `BANNED_WORDS` (copy deck, §16.7) | `@/lib/rules/copy` |
| `MONITOR_PLAIN`, `plainForCode()` (plain-English names) | `@/lib/rules/plain` |
| `distanceText()`, `distanceEvidence()` (unit-aware text) | `@/lib/rules/format` |
| `ERROR_CATALOG`, `ErrorCode`, `errorEntry()`, `codeForError()`, `scanErrorFor()` | `@/lib/errors/catalog` |
| `listDemoScenarios()`, `getDemoScenario()`, `DemoScenario`, `ScanFailure`, `DEMO_NOTICE` | `@/lib/demo` |
| `SignedReportPayload`, `SignedReportPayloadSchema` | `@/lib/report/payload` |
| `VerifyStatus`, `VERIFY_STATUSES`, `VERIFY_MESSAGES` | `@/lib/report/status` |
| `checkReportInBrowser()`, `verifyReportInBrowser()`, `PublicJwk` | `@/lib/report/verifyBrowser` |
| `Estimate`, `EstimateSchema` | `@/lib/estimate/estimate` |
| `Order`, `OrderSchema` | `@/lib/order/order` |
| `Selection`, `SelectionSchema` | `@/lib/order/selection` |
| `PartsResult`, `PartOffer`, `PartsResultSchema` | `@/lib/parts/types` |

Server-only modules: use **`import type`** only (a value import breaks the client build):

| Type | From |
|---|---|
| `Appraisal`, `AppraisalSummary`, `ScanError`, `NewAppraisal` | `@/lib/db/appraisals` |
| `VehicleInfo`, `Recall` | `@/lib/enrich/types` |
| `DiagnosisResult`, `Diagnosis`, `Finding`, `Cause` | `@/lib/ai/schemas` |
| `ReportData`, `ReportResult` | `@/lib/db/report` |
| `AppraisalStatus` (`draft`, `scanning`, `scan_failed`, `scanned`, `diagnosed`, `estimated`, `shared`) | `@/lib/db/schema` |

## Typical flows

- **Real car:** `POST /appraisals` → `PUT /appraisals/:id/scan-status {scanning}` → (Bluetooth scan in the
  browser) → `PUT /appraisals/:id/scan` (or `scan-status {scan_failed, error}`) → `POST .../diagnose` →
  `POST .../parts` → `PUT .../selection` → `GET .../order.csv` / `POST .../share` / `POST .../report`.
- **Demo car, one call:** `POST /demo/appraisals {scenarioId}` → findings screen for `GET /appraisals/:id`,
  then the same steps from diagnose on.
- **Demo car, with the scan animation:** `POST /appraisals` → `GET /demo/scenarios/:id/scan` → animate →
  `PUT /appraisals/:id/scan` with `scan` (or `scan-status` with `failure` for failed-scan).
- **Buyer with a QR code:** `/verify/<reportId>` page → `GET /reports/:reportId/verify`.
- **Chat about a scanned car:** `GET /appraisals/:id/chat` (history and chips) → `POST /appraisals/:id/chat
  {message}` with `Accept: text/event-stream` → append `delta` text → replace it with `done.message`.

## Dealer routes (PIN gate)

### POST /api/appraisals

Creates a draft. Body: `{ userOdometerKm: number (> 0, km), customerFirstName?: string (≤ 60), baseValueCents?: integer, region?: string (2–10, default REGION) }`.
`customerFirstName` never leaves the server: it isn't sent to the AI, put in reports or signed.

`201 { id }`. Errors: `400 invalid_request`.

### GET /api/appraisals

Newest 50: `200 { appraisals: AppraisalSummary[] }`, each
`{ id, createdAt, updatedAt, status, customerFirstName: string|null, userOdometerKm, scenarioId: string|null, vehicle: { year, make, model, trim? } | null, flagCounts: { high, medium, info }, dtcCount, confidence: TradeInConfidence | null }`.
`confidence` is null before a scan (the list's Trade-in Confidence chip).
`customerFirstName` is for the dealer's own list only: it never goes on the customer report, the signed report or the
AI request.

### GET /api/appraisals/:id

`200 Appraisal & { confidence, headline, units, monitorHints }` (`units` is `imperial` or `metric`, from `UNITS`).
`monitorHints` is `{ status: "guidance"|"unknown", scope: "general", vehicleNote, hints: [{ monitor, label, hint }],
driveCycle, tipsNote, note, sources: [{ title, url }] } | null`: driving that may finish the unfinished self-tests.
Null before a scan or when every supported self-test has finished; `unknown` when the car reported none. It is always
general guidance (there is no vehicle-specific data) and never promises a distance or time. `driveCycle` follows the
New York DMV page; the per-test `hint`s are not taken from a cited page.



| Field | Type | Null until |
|---|---|---|
| `id`, `createdAt`, `updatedAt`, `status`, `userOdometerKm`, `region` | always set | |
| `customerFirstName`, `baseValueCents` | `string \| null`, `number \| null` | not given at create |
| `scenarioId` | `string \| null` | a demo scan |
| `scan` | `ScanResult \| null` | PUT scan |
| `vehicle` | `VehicleInfo \| null` | VIN decoded or typed in (stays null if the VIN can't be read) |
| `recalls` | `Recall[] \| null` | recalls were looked up (`null`: not checked; `[]`: none listed) |
| `recallsCheckedAt` | `string \| null` | when the list was fetched from its source (a cached list keeps that time); null if not checked, or stored before this was kept |
| `redFlags` | `RedFlag[] \| null` | PUT scan (sorted high → info) |
| `confidence` | `{ level: "low"\|"medium"\|"high", label, why: string[] (≤ 2) } \| null` | PUT scan |
| `headline` | `{ dealer: string, customer: string } \| null` | PUT scan |
| `scanError` | `{ code, message, step?, action?, at } \| null` | status `scan_failed` |
| `diagnosis` | `DiagnosisResult \| null` | diagnose (cleared by a new scan) |
| `parts` | `PartsResult[] \| null` | parts lookup |
| `selection` | `Selection \| null` | PUT selection |
| `estimate`, `order` | `Estimate \| null`, `Order \| null` | parts lookup or PUT selection |

Errors: `404 not_found`.

### PATCH /api/appraisals/:id

Corrects a mistake after the fact. Body: any of `{ userOdometerKm?: number (> 0, km), customerFirstName?: string | null,
baseValueCents?: integer | null }`, at least one. `null` clears the name or value. `200` the updated appraisal, same
shape as GET.
- A new `userOdometerKm` is also written into the saved scan (`scan.odometer.userKm`) and the red flags are re-run,
  so a false `RF-ODO-MISMATCH` from a typo goes away (and a real mismatch appears). Diagnosis, parts and estimate are kept.
- A new `baseValueCents` refreshes a saved estimate and parts order, so the trade-in numbers match.
- Reports already issued are not changed: a signed report keeps the reading it was signed with.

Errors: `400 invalid_request` (also for an empty body), `404 not_found`.

### DELETE /api/appraisals/:id

`204`. Removes the appraisal for good. Its customer share links stop opening and its signed reports stop verifying
(`report_not_found`), because they are deleted with it. `404 not_found`.

### PUT /api/appraisals/:id/scan

Body: a `ScanResult` ([scan-format.md](scan-format.md)). The server validates it, decodes the VIN and looks up
recalls, runs the red-flag rules (its answer is the stored, authoritative one) and clears anything computed from
an older scan (diagnosis, parts, selection, estimate, order, scanError). Status becomes `scanned`.

`200 { redFlags: RedFlag[], confidence: TradeInConfidence, headline: { dealer, customer }, vehicle: VehicleInfo | null, recalls: Recall[] | null, notices: string[], rawLogCheck }`.
`notices` are user-facing lines such as "We couldn't read the VIN. Type it in, or enter the year, make and model."
`rawLogCheck` is `{ status: "consistent" | "mismatch" | "no_log", checked: string[], mismatches: [{ field, scan, log }], lines, message }`:
the scan's values compared with its adapter log ([scan-format.md](scan-format.md)). A mismatch keeps the scan and adds
`message` to `notices`. GET `/api/appraisals/:id` returns the same `rawLogCheck` (null before a scan).
Errors: `400 invalid_request` (not a valid ScanResult), `404 not_found`.

### PUT /api/appraisals/:id/scan-status

Body: `{ status: "scanning" | "scan_failed" | "cancelled", error?: { code, message, step?, action? } }`. Call it with
`scanning` when a Bluetooth scan starts and with `scan_failed` when it fails before there is a result. Use a
catalog code (`scanErrorFor(err)` builds `{ code, message, action }` from a thrown error). `scanning` clears a
stored error; `scan_failed` without `error` stores the generic `scan_failed` one. Earlier scan data is kept.
Send `cancelled` when the user leaves mid-scan: the status goes back to what the stored data shows (`draft` with no scan).

`200 { id, status, scanError: { code, message, step?, action?, at } | null }`. Errors: `400 invalid_request`, `404 not_found`.

### PUT /api/appraisals/:id/vehicle

Typed-in vehicle when the VIN can't be read or decoded. Body: `{ year, make, model, trim?, engine: { displacementL?, cylinders?, code? }, fuel?, drive?, body?, electrification? }`.
Stored with `source: "manual"` (a later scan keeps it), refreshes recalls and red flags, and clears the diagnosis, parts,
estimate and order computed for the old vehicle.
`200 { vehicle, recalls, redFlags, notices }`. Errors: `400`, `404 not_found`.

### PUT /api/appraisals/:id/body-vin · DELETE

The VIN from the door-jamb label. Body: `{ vin, source: "barcode" | "typed" }`. Spaces, dashes and the leading `I`
some door barcodes carry are removed, then it must be 17 VIN characters. A later scan keeps it.
`200 { bodyVin: { value, source, at }, check: { status: "match" | "mismatch" | "no_ecu_vin", bodyVin, ecuVin, message } }`.
`message` is neutral: a mismatch says a replaced engine computer or a mis-read label can also cause it.
GET `/api/appraisals/:id` returns the same `check` as `bodyVinCheck` (null until a door VIN is saved), and a signed
report issued afterwards carries `bodyVin: { value, source, matchesEcu }`. `DELETE` → `204` removes it.
Errors: `400 invalid_request`, `404 not_found`.

### POST /api/appraisals/:id/photos · GET · DELETE /api/appraisals/:id/photos/:photoId

Condition photos (dents, tires, the dashboard). Body: `{ image: base64 (no data: prefix, ≤ 5 MB), mediaType:
"image/jpeg" | "image/png" | "image/webp", label?: string (≤ 60) }`. Up to 12 per appraisal.
`201 { id, createdAt, mediaType, label, sha256, bytes, url: "/api/photos/<id>", reminder }`. `GET` →
`{ photos: [...same...], reminder }`. `DELETE` → `204`. Show `reminder` before the camera opens (photograph the car,
not people). A signed report issued afterwards lists every photo's id and SHA-256 (optional `photos` field), and the
verify page checks each one (see `GET /api/reports/:reportId/photos`). Deleting a photo after signing makes it show
as missing there. Deleting the appraisal deletes its photos.
Errors: `400 invalid_request` (also over the limit), `404 not_found`.

### POST /api/appraisals/:id/diagnose

No body. Mock fixture in `AI_MODE=mock`, a live answer (cached) in `AI_MODE=live`; any AI problem falls back to
the knowledge base, never an error. `200 DiagnosisResult`:
`{ source: "ai"|"fixture"|"kb-fallback", model: string|null, promptVersion, createdAt, cached, notice: string|null, unverifiedCodes: string[], warnings: string[], diagnosis: Diagnosis }`.
Show `notice` when it isn't null (demo or offline). Clears parts, selection, estimate and order.
`promptVersion` is `diagnose-v3+trade-in-appraisal@…` when the appraisal skill is on (`AI_SKILL`, see
[ai.md](ai.md)), `diagnose-v2` when it is off.
Errors: `404 not_found`, `409 scan_required`.

### GET · POST · DELETE /api/appraisals/:id/chat

A chat about this one scanned car. Claude answers from its scan, red flags, diagnosis and estimate, using the
appraisal skill ([ai.md](ai.md)). The browser never holds an API key; the server does.

**POST** body `{ message: string, audience?: "dealer" | "customer" }`. `message` is 1–2000 characters (trimmed);
`audience` defaults to `"dealer"` and sets the tone; a `"customer"` answer never contains the dealer's offer math
(base value, suggested offer, deduction). **Send only the new message**: the server stores the history per
appraisal and sends the last 20 messages to the model, so a client can't add assistant turns.

Whole answer (default, `Accept: application/json`) → `200 ChatReply`:

```json
{
  "message": { "id": "01M8…", "role": "assistant", "content": "Yes, with caution…", "createdAt": "2026-11-29T10:12:00.000Z" },
  "source": "ai",
  "suggestions": ["What will the repair cost?", "How do I confirm it's the catalytic converter?"],
  "notice": null
}
```

- `message.content` is the answer: plain text with light Markdown (short paragraphs, `-` bullet lists, `**bold**`).
- `source`: `"ai"`, `"fixture"` (mock mode: a canned answer built from the scan; `notice` says so) or `"unavailable"`
  (the AI failed: `content` is a polite fallback and `notice` explains). **An AI problem is never an HTTP error.**
- `suggestions`: 0–3 follow-up questions for chips (from the model, else from the rules below, minus ones already asked).
- Checked in code before it is stored: URLs and part numbers removed, money amounts that aren't in the stored
  estimate replaced with "(see the estimate screen)", banned words replaced with neutral ones.

Streamed answer (send `Accept: text/event-stream`): server-sent events on the POST response. `EventSource` can't
POST, so read it with `fetch` and `response.body.getReader()`:

```
event: delta
data: {"text":"Yes, with "}

event: delta
data: {"text":"caution…"}

event: done
data: {"message":{…as above…},"source":"ai","suggestions":[…],"notice":null}
```

Append each `delta.text` as it arrives, then **replace the text with `done.message.content`**: `done` carries the
stored, checked message and is the source of truth. A failed AI call still ends with `done` (`source:
"unavailable"`). Only if the server itself fails after the stream started does it end with
`event: error` / `data: {"error":{"code":"chat_unavailable","message":"…","action":"…"}}` instead. Mock mode
streams its canned answer a few words at a time, so the streaming UI works without a key.

**GET** → `200 { messages: Array<{ id, role: "user"|"assistant", content, createdAt }>, suggestions: string[] }`:
the conversation so far, oldest first, and the starter chips minus questions already asked.

**DELETE** → `204`: clears the conversation.

Errors (before any answer starts; normal `{ error }` shape): `400 invalid_request` (empty or too-long message, bad
audience), `401 pin_required`, `404 not_found`, `409 scan_required` (POST only: no scan yet), `429
chat_rate_limited` (more than 20 questions a minute for one appraisal; wait a minute).

### GET /api/appraisals/:id/suggestions

Starter question chips for the chat about this car, built from rules (no AI call, instant and free).
`200 { suggestions: string[] }`: 3 to 5 questions once the car is scanned, in this order: the specific ones
("What does 'codes cleared recently' mean for this car?" when `RF-CLEARED-RECENT` fired, "Why does the car still
remember {code}?" for a permanent code, "What will the repair cost?" once an estimate exists, "How would a
mechanic confirm the cause of {code}?" for any code, or "What can't a scan like this check?" for a clean car),
then always "Is it safe to drive?" and "What should I ask the seller?". Before a scan (including a failed scan)
it is `[]`: the chat needs a scan first. Errors: `404 not_found`.

### POST /api/appraisals/:id/drive/narrate

Plain-English narration of a recorded test drive, from the appraisal skill ([ai.md](ai.md)). The
phone runs the drive rules (`src/lib/drive`) and sends what they produced. Body:
`{ summary: { minutes, distanceKm, maxSpeedKph: number|null, maxCoolantC: number|null, codesSeen: string[] }, findings: DriveFinding[] }`
(at most 12 findings). The AI writes one point per finding and never adds one; mock mode and any AI problem give a
standard summary from the findings' own text. Nothing is stored. `200 DriveNarrationResult`:
`{ source: "ai"|"template", model: string|null, promptVersion, createdAt, cached, notice: string|null, narration: { summary, points: Array<{ findingId, text }>, nextSteps: string[] } }`,
points ordered high → medium → info. Errors: `400 invalid_request`, `404 not_found`.

### POST /api/appraisals/:id/parts

Body (optional): `{ needKeys?: string[] }`; default: the needs of the high/medium causes. Results merge into what
is stored, and the estimate and order are recomputed. `200 { parts: PartsResult[] }`.
Errors: `404 not_found`, `409 diagnosis_required`.

### PUT /api/appraisals/:id/selection

Body: `{ selectedCauses: ["P0420:worn-cat", ...], orderOverrides?: { [needKey]: { qty?, offerIndex? } }, laborRate?, includeReserve? , manualLines? }`.
`manualLines: [{ label: string (1–80), amount: number (> 0, configured currency) }]` (≤ 20) are repairs the scan can't
see (tires, glass, paint). Each becomes an estimate line with `kind: "manual"` and `findingCode: "manual-N"`, counts in
the totals and the suggested offer (no shop supplies on top), and shows on the customer report like the other cost
lines. They also work for a car with no fault codes, and a new diagnosis keeps them. Send `[]` to remove them.
`includeReserve` omitted → the $300 uncertainty reserve applies when `RF-CLEARED-RECENT` or
`RF-MONITORS-INCOMPLETE` fired (the hero: expected 1,135). Status becomes `estimated`.
`200 { selection, estimate: Estimate, order: Order }` (`estimate.tradeIn` appears when `baseValueCents` was given, or when the vehicle is known: with no value entered the
server estimates a base value from the decoded VIN and odometer, and sets `tradeIn.baseSource: "estimated"`, `baseRange`
and `baseNotes`; the first `explanation` line says it is a rough estimate. An estimated base value is never put on
a shared or signed report. A typed value always wins and leaves `baseSource` unset).
Errors: `400 unknown_cause`, `404 not_found`, `409 diagnosis_required`.

### GET /api/appraisals/:id/order.csv

The parts order as a CSV download (UTF-8 BOM, CRLF, `Content-Disposition: attachment`). A plain `<a href>`
works behind the PIN because the gate accepts the `app_pin` cookie. Errors: `404 not_found`, `409 diagnosis_required`.

### GET · POST /api/appraisals/:id/share · DELETE /api/share/:token

`POST` body `{ showOffer?: boolean }` (default false) → `201 { url, token, expiresAt }`; `url` is the customer
report page `/r/<token>`. Status becomes `shared`. `DELETE /api/share/:token` → `204` (revoke); `404 not_found`.
`GET` → `200 { share: { url, token, expiresAt, showOffer } | null }`: the newest link that is not revoked or expired.

### GET · POST /api/appraisals/:id/report

Issues a signed scan report. Body (optional): `{ showOffer?: boolean }`.
`201 { reportId, url, payload: SignedReportPayload, signature, kid }`; `url` is the QR target `/verify/<reportId>`.
Errors: `404 not_found`, `409 scan_required`, `500 report_generation_failed`.
`GET` → `200 { report: { reportId, url, payload, signature, kid } | null }`: the newest report, only while its scan,
odometer and vehicle still match the appraisal.

### GET /api/appraisals/:id/earlier-reports

`200 { reports: [{ reportId, scannedAt, codeCount }], handover: { reportId, scannedAt } | null }`.
`reports`: up to 3 earlier signed reports of the same car (same VIN read from the car) as the appraisal's current
signed report, newest first; `[]` when this scan is not signed. `handover`: the newest report this appraisal signed
from a scan before its current one, for `POST /api/reports/:reportId/compare`; `null` if there is none.

### POST · DELETE /api/appraisals/:id/handover-session

Live handover check. `POST` → `201 { sessionId, url }` for the newest signed report; `url` is the QR target
`/handover/<sessionId>`. A session already running for that report is returned unchanged; one for an older report
ends. Errors: `404 not_found`, `409 signed_report_required`, `500 report_generation_failed`.
`DELETE` → `204`, ends the appraisal's session.

### POST /api/vin · POST /api/recalls

`POST /api/vin { vin }` → `200 VehicleInfo`; errors `400`, `404 vin_not_decoded`, `503 lookup_unavailable`.
`POST /api/recalls { make, model, year }` → `200 { recalls: Recall[], lookupUrl }`; error `503 lookup_unavailable`.
PUT scan already does both, so the UI rarely needs them.

### POST /api/odometer-photo

Reads the odometer from a dashboard photo. Body: `{ image: base64 (no data: prefix, ≤ about 5 MB), mediaType:
"image/jpeg" | "image/png" | "image/webp" }`. `200 { source: "ai" | "mock" | "unavailable", suggestion: { km, shown,
unit: "km" | "mi", confidence, note } | null, notice, privacy }`.
- It only suggests a number and saves nothing. Show `suggestion.shown` and `unit` and let the user confirm or correct
  it, then send the confirmed km with `POST /api/appraisals` (or `PATCH`). Never fill the field silently.
- `AI_MODE=mock` returns the hero demo reading (180,890 km) without sending the photo anywhere. `AI_MODE=live` calls
  Claude vision with `AI_MODEL_EXTRACT`, which costs money.
- An unreadable photo or an AI problem is still `200`, with `suggestion: null` and a `notice` to type the reading.
- Show `privacy` before the photo is taken: in live mode the photo goes to the AI provider, so frame only the dashboard.

Errors: `400 invalid_request`, `401 pin_required`.

## Public routes

### GET /api/report/:token

Customer report data for `/r/[token]` (server components can call `buildReportData(token)` from
`@/lib/db/report` instead). `200 ReportData`: no customer name, VIN, base value or dealer text. Nullable:
`scannedAt`, `vehicle`, `summary`, `headline` (customer line), `confidence` (`{ level, label }`, no dealer "why"),
`costs`, `notice`; `offer` only when the link was shared with `showOffer`.
`offer.repairChoice` (`{ low, high, deduction, note }`) puts the shop repair range next to the offer deduction, so the
seller can choose between repairing first and taking the deduction. `note` is a neutral sentence that promises no
particular value. Show it next to the offer.
Each of `findings` has `statuses`: how the car reported that code (`stored`, `pending`, `permanent`), taken from the
scan and empty when the scan has none for it. The page explains each status it shows.

`emissions` (`{ verdict, title, detail }`, null without a scan) says whether the car would pass the OBD part of an
emissions test today (#120): `verdict` is `ready`, `not_ready`, `fail` (check-engine light on) or `unknown`. Show
`EMISSIONS_NOTE` from `@/lib/rules/emissions` with it, since rules vary by province and state.

`?lang=fr` (issue #53) returns `lang: "fr"` with the fixed text, red flags, headline, confidence label, urgency and
self-test names in French. A red flag or headline that can't be matched to its stored English stays in English
with `inEnglish: true` / `headlineInEnglish: true`. Text the AI or the dealer wrote (summary, explanations, repairs,
cost lines, parts) is always English; the page marks it "en anglais". The page itself is `/r/<token>?lang=fr`.
Errors: `404 not_found`, `410 expired`, `410 revoked`.

### GET /api/reports/:reportId · GET /api/report-key

`GET /api/reports/:reportId` → `200 { payload, signature, kid }`; `404 report_not_found`.
`GET /api/report-key` → `200 { kid, alg: "ES256", jwk }` for checking in the browser.

### GET /api/handover/:sessionId

Public, always `200`: `{ state: "ended" | "expired" | "not_found" }`, or for a running session
`{ state: "live", code, secondsLeft, reportId, summary: { vehicle, vin, scannedAt, demo, scanComplete, selfTests: { complete, total, notFinished } } }`.
`code` is the 6-digit session check code both phones show. `summary` comes from the signed report, and only while it
verifies; `vin` is the one read from the car. Sessions last 10 minutes and live in server memory, so a restart ends
them. Poll every few seconds and hide the code when answers stop (`handoverScreen()` in
`src/lib/report/handoverView.ts`).

### GET /api/reports/:reportId/explain · GET /api/report/:token/explain

A plain-English "what this report means" for the verify page (by report id) and the customer report (by share
token), from the appraisal skill ([ai.md](ai.md)). Never an AI error: mock mode (`AI_MODE=mock`) and
any AI problem give a standard explanation built from the copy deck. `200 ReportExplanationResult`:
`{ source: "ai"|"template", model: string|null, promptVersion, createdAt, cached, notice: string|null, label, explanation: { summary, points: string[], askTheSeller: string[] } }`.
Always show `label` next to it ("AI explanation of this report. It is not part of the signed report."): the
explanation is not signed. Show `notice` when it isn't null. Live answers are cached for 30 days by the report's
facts (no VIN, ids, dates or offer go to the AI), so each distinct report costs at most one AI call.
Errors: by id `404 report_not_found`; by token `404 not_found`, `410 expired`, `410 revoked`, `409 scan_required`.

### Verify: the four states

Every check answers exactly one `status`. Map each to one UI state:

| status | Meaning | Reasons |
|---|---|---|
| `verified` | Matches its signature, signed by this server's key | `null` |
| `modified` | Changed after signing | `signature_mismatch`; `invalid_payload` (no longer the shape the server signs) |
| `not_found` | No report with this id (by id only) | `not_found` |
| `unable_to_verify` | The check can't run: not a pass and not proof of an edit | `unknown_key` (key rotated or another server); `malformed_signature` (damaged or cut short) |

`message` explains the reason; `action` is the next step (null when verified).

**`GET /api/reports/:reportId/verify`** (the QR page) → always `200`:
`{ status, reason: string|null, message, action: string|null, report?: { payload, signature, kid }, questions?: { id, text }[] | null }`.
`report` is there whenever the report exists. Only present it as trustworthy when `status` is `verified`.
`questions` is "what to ask the seller": fixed, neutral questions built from the report's red flags and codes
(`sellerQuestions()` in `src/lib/rules/questions.ts`). It is set only when `status` is `verified`, otherwise `null`.

**`POST /api/reports/verify { payload, signature, kid }`** (an uploaded copy) → always `200`:
`{ valid: boolean, status, reason: string|null, message, action: string|null }`. Errors: `400 invalid_request`
(body isn't `{ payload: object, signature, kid }`), `500 report_verification_failed`.

**`POST /api/reports/:reportId/compare { scan: ScanResult } | { demo: true }`** (handover re-scan, public, nothing
stored) → `200 { status, reason, message, comparison }`. `comparison` is `null` unless the stored report verifies:
`{ scannedBefore, scannedAfter, sameVin: boolean|null, vinBefore, vinAfter, newCodes, goneCodes, clearedSince:
boolean|null, odometerChangeKm: number|null, odometerSource: "engine-computer"|"entered"|null, summary: string[] }`.
`clearedSince` is true when a reset counter went down after the report. `summary` holds neutral sentences for the
screen. `{ demo: true }` uses the hero car's handover demo scan (240 km later, codes cleared again, a new pending
P0456) and only works for a demo report (else `400 invalid_request`). Logic: `compareWithReport()` in
`src/lib/report/compare.ts`.

**`GET /api/reports/:reportId/photos`** (the verify page, public) → always `200 { status, photos }`. Every
condition photo the signed report lists, checked against the hash it was signed with:
`[{ id, sha256, mediaType, label?, status: "match" | "changed" | "missing", url: string | null }]`. Photos are only
checked when the report itself verifies; otherwise `photos` is `[]`. `GET /api/photos/:photoId` serves the stored
bytes (public; the id is a 128-bit random token).

**`GET /api/reports/:reportId/repair-proof?before=<reportId>`** (before and after a repair, public, nothing stored) →
`200 { proof, message }`. `proof` is `{ beforeScannedAt, proven, demo, goneCodes, newCodes, lines: string[] }`, or
`null` with the reason in `message` unless both reports verify, have the same VIN read from the car, are both demo or
both real, and `before` is the earlier scan. The verify page shows it at `/verify/<reportId>?before=<reportId>`.
`proven` needs codes gone, none left or new, every self-test finished, a complete scan and no recent reset.

**On the device:** `checkReportInBrowser({ payload, signature, kid }, await (await fetch("/api/report-key")).json())`
gives the same `{ status, reason, message, action }` with WebCrypto (needs HTTPS), so the buyer's own browser
does the check.

## Demo routes (public, demo data)

Demo mode works in production and without an API key. Every response carries
`demo: true` and `notice: "Demo data: synthetic scans of demo cars, not real vehicles."`; show the notice.
Scenario ids: `cleared-jetta` (hero), `misfire-f150`, `lean-camry`, `clean-civic`, `incomplete-scan`, `failed-scan`.
Demo scans always use the VIN and recall fixtures.

- **`GET /api/demo/scenarios`** → `200 { demo, notice, scenarios: [{ id, title, description, hero, vehicleLabel, userOdometerKm, expected }] }`,
  `expected = { outcome: "scan"|"failed", redFlags: RedFlagId[], confidence: "low"|"medium"|"high"|null, errorCode: string|null }`.
  Distances in `description` are written in the configured `UNITS`.
- **`GET /api/demo/scenarios/:id/scan`** → `200 { demo, notice, scenarioId, scan: ScanResult | null, failure: { step, error: { code, message, action } } | null }`.
  `scan` is stamped as finishing now; PUT it to `/api/appraisals/:id/scan` unchanged. For `failed-scan`, `scan`
  is null and `failure` is what the browser would report. Error: `404 scenario_not_found`.
- **`POST /api/demo/appraisals { scenarioId, customerFirstName?, baseValueCents? }`** → `201 { demo, notice, id, status }`.
  Creates the appraisal and saves the scan in one call (`status: "scanned"`); for `failed-scan` the appraisal is
  `scan_failed` with the scenario's `scanError`. Errors: `400 invalid_request`, `404 scenario_not_found`.
- **`POST /api/demo/reset { scenarioId? }`** (default `DEMO_DEFAULT_SCENARIO`; needs the PIN) →
  `200 { demo, notice, removed, id, status }`. Deletes every demo appraisal (`scenarioId` set) with its share links
  and signed reports, keeps real cars, then creates one fresh demo appraisal. An unknown scenario is `404
  scenario_not_found` and deletes nothing. The screen must ask for confirmation first.
- **`POST /api/demo/report-examples { scenarioId? }`** (default `DEMO_DEFAULT_SCENARIO`) →
  `200 { demo, notice, scenarioId, valid: { payload, signature, kid }, tampered: { payload, signature, kid }, change: { field: "odometer.userKm", from, to } }`.
  Both are signed with the server's current key; `tampered` has the odometer rolled back 40,000 km, so it fails.
  Nothing is stored. In the UI, call it "an edited copy". Errors: `404 scenario_not_found`, `409 scan_required` (failed-scan).

## Error codes

All of them, with message and action, are in `src/lib/errors/catalog.ts` (`ERROR_CATALOG`). HTTP status `—`
means the browser raises it (scan, Bluetooth, verify outcomes) and the API never returns it as an error.

| Code | Status | Code | Status |
|---|---|---|---|
| `invalid_json`, `invalid_request`, `unknown_cause` | 400 | `bluetooth_unsupported`, `insecure_context`, `picker_cancelled` | — |
| `pin_required`, `pin_invalid` | 401 | `adapter_not_found`, `car_not_responding`, `bus_error` | — |
| `chat_rate_limited` | 429 | | |
| `not_found`, `scenario_not_found`, `vin_not_decoded`, `report_not_found` | 404 | `unsupported_protocol`, `disconnected`, `scan_timeout` | — |
| `scan_required`, `diagnosis_required`, `signed_report_required` | 409 | `vin_unreadable`, `data_unsupported`, `scan_incomplete` | — |
| `expired`, `revoked` (share links) | 410 | `scan_failed`, `command_blocked` | — |
| `stored_data_invalid`, `internal_error`, `report_generation_failed`, `report_verification_failed` | 500 | `report_modified`, `report_unverifiable` | — |
| `lookup_unavailable`, `chat_unavailable` (only as an SSE `error` event) | 503 | | |

`codeForError(err)` maps the OBD error classes (`src/lib/obd/errors.ts`) and Web Bluetooth `DOMException`s
(`NotFoundError` = chooser cancelled, `SecurityError` = not https, `NetworkError` = connection lost) to a code.

## curl examples

```bash
B=http://localhost:3000/api   # add -H "x-app-pin: 1234" to dealer calls if APP_PIN is set

# Demo: one call, then read it back
curl -s -X POST $B/demo/appraisals -H 'content-type: application/json' -d '{"scenarioId":"cleared-jetta","baseValueCents":900000}'
# {"demo":true,"notice":"Demo data: ...","id":"01M8JD17GAEJ15J90M9V3DDBV1","status":"scanned"}
ID=01M8JD17GAEJ15J90M9V3DDBV1
curl -s $B/appraisals/$ID          # redFlags: RF-PERMANENT-ONLY, RF-CLEARED-RECENT, ...; confidence.level "low"

# Real flow: create, scan, diagnose, parts, choose, export
curl -s -X POST $B/appraisals -H 'content-type: application/json' -d '{"userOdometerKm":180890}'
curl -s -X PUT $B/appraisals/$ID/scan-status -H 'content-type: application/json' -d '{"status":"scanning"}'
curl -s $B/demo/scenarios/cleared-jetta/scan | python3 -c 'import sys,json; print(json.dumps(json.load(sys.stdin)["scan"]))' > scan.json
curl -s -X PUT $B/appraisals/$ID/scan -H 'content-type: application/json' --data @scan.json
curl -s -X POST $B/appraisals/$ID/diagnose
curl -s -X POST $B/appraisals/$ID/parts
curl -s -X PUT $B/appraisals/$ID/selection -H 'content-type: application/json' -d '{"selectedCauses":["P0420:worn-cat"]}'
curl -s -o order.csv $B/appraisals/$ID/order.csv

# A failed scan
curl -s -X PUT $B/appraisals/$ID/scan-status -H 'content-type: application/json' \
  -d '{"status":"scan_failed","error":{"code":"car_not_responding","message":"The car isn'\''t answering.","step":"handshake"}}'

# Share link and signed report
curl -s -X POST $B/appraisals/$ID/share -H 'content-type: application/json' -d '{"showOffer":false}'
curl -s -X POST $B/appraisals/$ID/report      # {"reportId":"u2Sw...","url":"http://localhost:3000/verify/u2Sw...",...}

# Verify (public)
curl -s $B/reports/u2SwXJtakah08LwptiKoeA/verify   # {"status":"verified","reason":null,...}
curl -s $B/reports/nope/verify                     # {"status":"not_found","reason":"not_found",...}
curl -s -X POST $B/demo/report-examples -H 'content-type: application/json' -d '{}' > ex.json
python3 -c 'import json; json.dump(json.load(open("ex.json"))["tampered"], open("t.json","w"))'
curl -s -X POST $B/reports/verify -H 'content-type: application/json' --data @t.json
# {"valid":false,"status":"modified","reason":"signature_mismatch",...}

# PIN
curl -s $B/pin                                                                  # {"required":false}
curl -s -c jar -X POST $B/pin -H 'content-type: application/json' -d '{"pin":"1234"}'   # then -b jar
```
