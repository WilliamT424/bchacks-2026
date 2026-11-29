# Scan format

What the phone sends after a scan: one `ScanResult` JSON object, `PUT /api/appraisals/:id/scan` (see
[api.md](api.md)). The zod schema is `ScanResultSchema` in `src/lib/scan/types.ts` (PLAN.md §10.2); import it
in the browser to validate before sending.

## Parsed data, not raw responses

The browser sends **parsed, decoded data**: the ScanResult below. The server needs nothing else. It does
not parse ELM327 text.

`rawLog` is optional: the last 300 lines of the adapter transcript (commands prefixed with `>`, then the
adapter's reply lines, as in PLAN.md Appendix B). A full scan of any demo car takes well under 300 lines. The
server re-decodes the VIN, warning light, codes, reset counters and odometer PID from it with the same parsers
(`checkRawLog()` in `src/lib/report/rawLogCheck.ts`) and compares them with the decoded values. A value the log
doesn't contain is not checked. A mismatch is marked (a notice on PUT scan, `rawLogCheck` on GET), not rejected.
A signed report carries the log's SHA-256 and the check result, never the log itself. The log is never used for
red flags, never sent to the AI and never put in a share link. Send it from real scans: without it the check
can't run.

## Who computes what

| In the browser (`src/lib/obd`, `src/lib/scan`, bot-owned, in progress) | On the server (authoritative) |
|---|---|
| Web Bluetooth transport, ELM327 session, read-only command guard | Validate the ScanResult |
| ISO-TP reassembly and parsing, PID / DTC / monitor / VIN decoding, VIN check digit | VIN decode (NHTSA vPIC, or fixtures in mock mode) and recalls |
| `engineRunning` (rpm > 300), `complete`, `errors` | Red flags (`evaluate()`), stored and signed |
| Optional: `evaluate()` and `confidenceForScan()` from `src/lib/rules` for instant UI | Trade-in confidence and headline |
| | Diagnosis, parts, estimate, order, share links, signed reports |

The browser's red flags are only a preview: always replace them with the `redFlags` that PUT scan returns.

## Fields

PIDs are Mode 01 unless noted. Formulas are in PLAN.md §8.6–§8.9. A PID the car doesn't support (not in the
bitmask, `NO DATA`, or a `7F` negative response) gives `null` or a missing key, never an entry in `errors`.

| Field | Type | Filled from |
|---|---|---|
| `schemaVersion` | `1` | constant |
| `startedAt`, `finishedAt`, `durationMs` | ISO strings, ms | scan clock |
| `transport` | `"webbluetooth" \| "mock" \| "websocket"` | which transport ran; `mock` marks demo data (the signed report then says `demo: true`) |
| `scenarioId?` | string | demo scenario id (mock only) |
| `adapter.version` | string \| null | `ATZ` / `ATI` banner, e.g. `ELM327 v1.5` |
| `adapter.protocol`, `protocolLabel` | string \| null | `ATDPN` (`A6` → `"6"`; "A" means auto-detected) and its name (`ISO 15765-4 (CAN 11/500)`) |
| `adapter.voltage` | number \| null | `ATRV` (`14.1V` → 14.1) |
| `vin.value`, `source`, `checkDigitValid` | string \| null, `"obd" \| "manual" \| null`, boolean \| null | Mode 09 PID 02 (`0902`, multi-frame); `manual` when typed in; ISO 3779 check digit (a mismatch is not a reason to reject) |
| `ecus` | string[] | response headers to `0100` (`7E8` engine, `7E9` transmission, ...) |
| `supportedPids` | `{ [ecu]: string[] }` | bitmasks from `0100`, `0120`, `0140`, `0160`, `0180`, `01A0`; two-digit uppercase hex |
| `mil.on`, `mil.dtcCount` | boolean, int | `0101` byte A: bit 7, bits 0–6 |
| `monitors` | `{ [MonitorName]: { state, continuous } }` | `0101` bytes B–D (§8.8); `misfire`, `fuelSystem`, `components` are continuous; absent or `unsupported` when the car doesn't have the test |
| `ignition` | `"spark" \| "compression" \| null` | `0101` byte B bit 3 |
| `dtcs` | `Dtc[]` | Mode `03` (stored), `07` (pending), `0A` (permanent); `{ code, kind, ecu, system, generic }`, one entry per code, kind and ECU |
| `sinceCleared.distanceKm` | number \| null | `0131` (km, saturates at 65,535) |
| `sinceCleared.warmups` | number \| null | `0130` (saturates at 255) |
| `sinceCleared.minutes` | number \| null | `014E` (engine run time, minutes) |
| `sinceCleared.saturated` | `{ distance, warmups }` | true when `0131` = 65535 or `0130` = 255 (show "255+") |
| `withMil.distanceKm`, `withMil.minutes` | number \| null | `0121`, `014D` |
| `freezeFrame` | object \| null | Mode 02: `020200` (the code that stored it), then `020400`, `020500`, `020C00`, `020D00`; null when none is stored |
| `live` | `{ loadPct?, coolantC?, rpm?, speedKph?, runtimeS?, fuelPct?, moduleV? }` | `0104`, `0105`, `010C`, `010D`, `011F`, `012F`, `0142` (supported ones only) |
| `odometer.pidKm` | number \| null | `01A6` (newer cars only), km |
| `odometer.userKm` | number | the dashboard reading the dealer typed, **in km** (same as the appraisal's `userOdometerKm`) |
| `engineRunning` | boolean \| null | rpm > 300; null if rpm wasn't read |
| `errors` | `{ step, code, message }[]` | non-fatal step failures; use catalog codes (`scanErrorFor(err)` in `src/lib/errors/catalog.ts`). A module whose answer was broken while another's was kept is recorded too, once per step, with its header in the message |
| `complete` | boolean | false when the scan stopped early (e.g. Bluetooth dropped) |
| `rawLog?` | string[] | optional transcript, see above |

`step` is one of the orchestrator steps (PLAN.md §10.1): `connect`, `handshake`, `discover`, `vin`, `mil`,
`readiness`, `history`, `freeze`, `live`, `enrich`.

A scan that fails at `connect` or `handshake` has no ScanResult: send
`PUT /api/appraisals/:id/scan-status { status: "scan_failed", error }` instead.

## The red flags these fields drive

| Rule | Reads |
|---|---|
| RF-PERMANENT-ONLY | `dtcs` (a permanent code and no stored code); `errors` (never fires when the `mil` step failed) |
| RF-CLEARED-RECENT | `sinceCleared` (< `CLEARED_KM_THRESHOLD` km, < 10 warm-ups or < 300 min) |
| RF-MONITORS-INCOMPLETE | `monitors` (supported, non-continuous, incomplete) |
| RF-MIL-ON, RF-MIL-DISTANCE | `mil.on`, `withMil.distanceKm` |
| RF-PENDING, RF-NETWORK | `dtcs` (pending codes; any U-code) |
| RF-ODO-MISMATCH | `odometer.pidKm` vs `odometer.userKm` |
| RF-BATTERY | `live.moduleV` (else `adapter.voltage`) and `engineRunning` |
| RF-SCAN-INCOMPLETE | `complete`, `errors` |
| RF-CODES-UNREAD | `complete`, and an `errors` entry with step `mil` |
| RF-RECALLS | the server's recalls for the decoded vehicle |

## Sample: the hero car (cleared-jetta)

The demo fixture `src/lib/demo/scenarios/cleared-jetta.json`, without its `_fixture` marker. Demo data: a
synthetic VIN, not a real car. `rawLog` is the PLAN.md Appendix B.1 transcript these values decode from.

```json
{
  "schemaVersion": 1,
  "startedAt": "2026-11-28T02:10:00.000Z",
  "finishedAt": "2026-11-28T02:10:05.200Z",
  "durationMs": 5200,
  "transport": "mock",
  "scenarioId": "cleared-jetta",
  "adapter": {"version": "ELM327 v1.5", "protocol": "6", "protocolLabel": "ISO 15765-4 (CAN 11/500)", "voltage": 14.1},
  "vin": {"value": "3VWD17AJ9EM359623", "source": "obd", "checkDigitValid": true},
  "ecus": ["7E8"],
  "supportedPids": {"7E8": ["01", "03", "04", "05", "06", "07", "0B", "0C", "0D", "0E", "0F", "10", "11", "13", "15", "1C", "1F", "20", "21", "30", "31", "40", "42", "4D", "4E"]},
  "mil": {"on": false, "dtcCount": 0},
  "monitors": {
    "misfire": {"state": "complete", "continuous": true},
    "fuelSystem": {"state": "complete", "continuous": true},
    "components": {"state": "complete", "continuous": true},
    "catalyst": {"state": "incomplete", "continuous": false},
    "heatedCatalyst": {"state": "unsupported", "continuous": false},
    "evap": {"state": "incomplete", "continuous": false},
    "secondaryAir": {"state": "unsupported", "continuous": false},
    "acRefrigerant": {"state": "unsupported", "continuous": false},
    "o2Sensor": {"state": "incomplete", "continuous": false},
    "o2Heater": {"state": "complete", "continuous": false},
    "egrVvt": {"state": "unsupported", "continuous": false}
  },
  "ignition": "spark",
  "dtcs": [{"code": "P0420", "kind": "permanent", "ecu": "7E8", "system": "powertrain", "generic": true}],
  "sinceCleared": {"distanceKm": 15, "warmups": 2, "minutes": 25, "saturated": {"distance": false, "warmups": false}},
  "withMil": {"distanceKm": 0, "minutes": 0},
  "freezeFrame": null,
  "live": {"coolantC": 83, "rpm": 680, "speedKph": 0, "moduleV": 14.09},
  "odometer": {"pidKm": null, "userKm": 180890},
  "engineRunning": true,
  "errors": [],
  "complete": true,
  "rawLog": [
    ">ATZ", "ELM327 v1.5", ">ATE0", "OK", ">ATL0", "OK", ">ATS1", "OK",
    ">ATH1", "OK", ">ATSP0", "OK", ">ATAT1", "OK", ">0100", "SEARCHING...",
    "7E8 06 41 00 BE 3F A8 13", ">ATDPN", "A6", ">ATRV", "14.1V", ">0120", "7E8 06 41 20 80 01 80 01", ">0140",
    "7E8 06 41 40 40 0C 00 00", ">0902", "7E8 10 14 49 02 01 33 56 57", "7E8 21 44 31 37 41 4A 39 45", "7E8 22 4D 33 35 39 36 32 33", ">0101", "7E8 06 41 01 00 07 65 25", ">03",
    "7E8 02 43 00", ">07", "7E8 02 47 00", ">0A", "7E8 04 4A 01 04 20", ">0121", "7E8 04 41 21 00 00", ">0130",
    "7E8 03 41 30 02", ">0131", "7E8 04 41 31 00 0F", ">014D", "7E8 04 41 4D 00 00", ">014E", "7E8 04 41 4E 00 19", ">020200",
    "7E8 05 42 02 00 00 00", ">0105", "7E8 03 41 05 7B", ">010C", "7E8 04 41 0C 0A A0", ">010D", "7E8 03 41 0D 00", ">0142",
    "7E8 04 41 42 37 0A", ">01A6", "NO DATA"
  ]
}
```

The server answers with four red flags (P0420 in permanent memory, codes cleared 9 miles ago, 3 self-tests not
finished, 1 recall), confidence Low, and the headline "Codes cleared 9 mi ago. P0420 still in permanent memory,
so the fault was likely not repaired."
