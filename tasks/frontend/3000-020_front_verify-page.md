# Build the public verify page

## Why
The page a buyer opens from the QR code (PLAN.md v2 §16.6 S10). Read docs/api.md "Verify: the four states" and docs/signed-report.md.

## What to change
Add `src/app/verify/[reportId]/page.tsx`: public, light theme (`.report-light`), mobile-first.

- Call `GET /api/reports/:reportId/verify`. Where HTTPS allows, also run `checkReportInBrowser()` with the key from `/api/report-key`.
- Show one large status, never by colour alone:
  - Verified: unchanged since the scan on {date}
  - Changed: this report was edited after signing
  - Report not found
  - Unable to verify
- Then the report contents: vehicle and VIN from the car, scan time, odometer, red flags with evidence, codes, self-tests, reset evidence.
- Show the demo-data label when `payload.demo` is true.
- Footer: what the signature proves and what it doesn't.

## Done when
A report issued in demo mode shows Verified. An unknown id shows Report not found. A test covers all four states.
