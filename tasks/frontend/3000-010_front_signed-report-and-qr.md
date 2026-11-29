# Add the Sign report button and QR code

## Why
The signed report is the product's lead feature (PLAN.md v2 §4 P0 item 4, §6 step 6). Read docs/api.md "POST /api/appraisals/:id/report".

## What to change
On the findings screen, add **Sign report**. It calls `POST /api/appraisals/:id/report`, then shows:
- a QR code for the returned `url`, using the `qrcode` package
- a copy-link button
- the report id
- a short line: "Anyone can check this report on their own phone."

Handle `409 scan_required` and `500 report_generation_failed` with the error catalog text.

## Done when
In demo mode with `cleared-jetta`, Sign report shows a QR code whose link opens `/verify/<reportId>`.
