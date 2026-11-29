# Build the "Check a copy" page

## Why
On stage we show that an edited report fails (PLAN.md v2 §16.6 S11). Read docs/api.md "POST /api/reports/verify" and "POST /api/demo/report-examples".

## What to change
A public page where the user pastes or uploads a report file `{payload, signature, kid}`. It calls `POST /api/reports/verify` and shows the same four states as the verify page.

In demo mode, two buttons load the valid example and "an edited copy" from `/api/demo/report-examples`. The edited copy has the odometer rolled back 40,000 km.

## Done when
The valid example shows Verified and the edited copy shows Changed.
