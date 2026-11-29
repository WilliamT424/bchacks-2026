# Build connect and scan screens in demo mode

## Why
Milestone M3 of PLAN.md. Read only these parts of it: §16.6 S2, S3.

## What to change
Build the scenario picker (from `GET /api/demo/scenarios`) and animated scan steps. In demo mode, fetch the scan with
`GET /api/demo/scenarios/:id/scan` and save it with `PUT /api/appraisals/:id/scan`, or use `POST /api/demo/appraisals`
when no animation is needed. For `failed-scan`, show its error and call `PUT /api/appraisals/:id/scan-status`.

## Done when
Choosing the hero demo car ends on the findings route.
