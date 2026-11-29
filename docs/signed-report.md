# Signed scan report

After a scan, the dealer can issue a signed report (`POST /api/appraisals/:id/report`). Its QR code links
to `/verify/<reportId>`, where a buyer's browser fetches the report (`GET /api/reports/:reportId`) and the
public key (`GET /api/report-key`), and checks the signature itself. An edited copy fails.

A verified report can also be printed as a one-page window sticker (`/verify/<reportId>/sticker`, issue #48):
vehicle, VIN read from the car, scan date, the verify QR code and one neutral line. Demo scans are labelled.
The QR code only opens on another phone once the app is served at a public HTTPS address (issue #5).

## How it works

- **Payload** (`src/lib/report/payload.ts`): report id, scan time, app version, the VIN read from the car's
  own computer (Mode 09; a typed VIN is kept in a separate, clearly labelled field), the user-entered
  odometer plus the odometer PID if the car reports one, codes by kind, MIL status, readiness monitors,
  reset evidence (distance, warm-ups and time since codes were cleared), red flags with their evidence,
  `vehicle.typedByHand` when the appraiser entered the year, make and model, and
  whether the scan came from the demo car. Never the customer's name. Offer math only if the dealer asks.
  Optional `bodyVin` (`{ value, source, matchesEcu }`): the door-jamb VIN and whether it matches the VIN from
  the car's computer. It is only there when one was entered, so reports signed before it existed still verify.
  Optional `photos` (`[{ id, sha256, mediaType, label? }]`): the condition photos stored when the report was
  issued, each with the SHA-256 of its bytes. The photos themselves stay on the server, and
  `GET /api/reports/:reportId/photos` checks each against its signed hash, so a swapped photo shows as changed.
  Reports without photos have no field and still verify.
- **Canonical JSON** (`src/lib/report/canonical.ts`): keys sorted at every level, no whitespace. The
  browser and the server produce the same bytes.
- **Signature**: ECDSA P-256 with SHA-256, raw `r||s` (IEEE P1363) encoding, base64url. That is exactly
  what WebCrypto's `{ name: "ECDSA", hash: "SHA-256" }` verifies, including on old Android Chrome and iPhone
  Safari. `src/lib/report/verifyBrowser.ts` is a ready-made browser check (it needs HTTPS, like Web
  Bluetooth). `POST /api/reports/verify` does the same check on the server, e.g. for an uploaded file.
- **Four answers** (`src/lib/report/status.ts`): every check ends as `verified`, `modified`, `not_found` or
  `unable_to_verify`. `signature_mismatch` and `invalid_payload` mean `modified` (the server only signs valid
  payloads, so one that no longer validates was edited); `unknown_key` and `malformed_signature` mean
  `unable_to_verify` (we can't run the check, which is neither proof of an edit nor a pass).
  `GET /api/reports/:reportId/verify` answers for a stored report (the QR page), `POST /api/reports/verify`
  for an uploaded copy, and `checkReportInBrowser()` in `verifyBrowser.ts` gives the same answer on the device.
- **Handover re-scan** (`src/lib/report/compare.ts`): `POST /api/reports/:reportId/compare` checks a new scan
  against a verified stored report: same VIN, new and gone codes, a reset since the report, and the odometer change.
  It proves what changed since the report, not why.
- **Key**: `REPORT_SIGNING_KEY` (PKCS8 PEM). If it is unset, the server generates a key once into
  `./data/report-signing-key.pem` (gitignored); tests use a throwaway key. `kid` is the first 16 hex
  characters of SHA-256 over the public key (SPKI DER).

## Live handover check

A signed report can be forwarded or shown later. On the findings screen, **Live handover check** starts a 10-minute
session: the scanning phone shows a QR code, and the buyer's phone opens `/handover/<sessionId>`. Both show the same
6-digit check code, the VIN read from the car, the scan time and the self-test summary of the signed report. An ended
or expired session shows neither code nor scan, and a screen that stops hearing from the server hides them.

Matching screens confirm a shared session only. They do not prove which car is in front of anyone or its condition,
and nothing is read from or sent to the car. No customer name is shown.

## What it proves, and what it doesn't

- It proves the report hasn't changed since the server signed it, which happens right after the scan
  reached the server. Changing one odometer digit, removing a code or changing the VIN breaks the signature.
- It does **not** prove the phone sent genuine data. The scan is decoded on the phone and posted as JSON,
  so a modified app, a fake adapter or tampered car electronics could feed false data before signing.
- It does **not** prove which car was scanned beyond the VIN the car's computer reported. Anyone with
  the key file can sign anything, so keep `REPORT_SIGNING_KEY` secret and stable. Rotating it makes old
  reports show as signed by an unknown key.
- Red flags are computed on the server from the decoded scan, never taken from the client. When the scan
  carries `rawLog` (the adapter transcript), the server re-decodes the VIN, warning light, codes, reset
  counters and odometer from it with the `src/lib/obd` parsers and compares (`src/lib/report/rawLogCheck.ts`).
  The signed payload then has an optional `rawLog: { sha256, lines, check: "consistent" | "mismatch" }`. That
  makes faking harder, not impossible: a modified app could fake the log as well as the values.
- Demo-car scans are signed too, but carry `demo: true` so the verify page can say so.

## Codes that couldn't be read

A finished scan with an error in the `mil` step (warning light or trouble codes not fully read) gets the red flag
`RF-CODES-UNREAD`, "Some checks couldn't be read". The signed payload records it as that flag in `redFlags`, so the
payload shape is unchanged and older reports still verify. The verify page, listing text, link card, handover
comparison and repair comparison read the flag and don't claim there are no codes or that a code has gone away.
Limit: a report signed from a scan whose red flags were stored before this rule existed doesn't carry it.

## Listing summary

**Copy for your listing** on the signed report panel shares (or copies) two lines built only from the signed payload
(`src/lib/report/listing.ts`): date, fault codes, self-tests, whether codes or the battery were reset recently, any
other warnings, and the verify link. Facts cannot be left out, and demo reports start with "DEMO DATA".

## Before and after a repair

When a signed scan has an earlier signed report of the same car, the findings screen offers to compare them. The page
is the newer report's verify page with `?before=<earlier reportId>`; nothing new is stored or signed. It says "Repair
proof" only when codes went away, none are left or new, every self-test has finished, the scan is complete and there
was no recent reset (`src/lib/report/repairProof.ts`). A link without `?before` is an ordinary report check.

Demo: sign the cleared Jetta, then run the "Jetta after the repair" demo car, sign it and tap **Compare with …**.

## Comparing two cars

`/verify/compare` takes two verify links (or `?a=<reportId>&b=<reportId>`) and lists them side by side: vehicle and
VIN, scan time, fault codes by status, reset history, warnings and self-tests (`src/lib/report/sideBySide.ts`). Each
report is checked first, the same way as on its verify page; one that does not pass shows its result and none of its
values. Missing values say so, and an empty code list from an incomplete scan is not shown as clean. The page never
scores or ranks the cars. A verified report's page links to it, and so does `/verify`. Nothing new is stored or signed.

## Inspection packet

`/appraisal/<id>/handoff` (dealer screen, linked from findings) puts one scan on a page a mechanic can be handed as a
printout or PDF (`src/lib/report/handoff.ts`): vehicle, codes, reset history, self-tests, sensor readings and failed
checks; then, kept apart, the app's warnings, recalls with their source, and fixed questions for the mechanic. It has
no customer name and no AI text. When the scan has a signed report, the saved copy carries its verify QR code; the
sensor readings and recall details are not part of what is signed. Nothing new is stored.

## Link preview card

A shared verify link shows a preview card (`src/app/verify/[reportId]/opengraph-image.tsx`, words from
`src/lib/report/card.ts`): vehicle, fault-code count, scan date, whether the codes or battery were reset recently or
the scan was incomplete, and a "Signed scan" badge. Demo reports are marked "Demo data". A missing report, or one
whose signature does not check out, gets a generic card with no car details. Chat apps only fetch it from a public
HTTPS address, and they may keep an old copy.
