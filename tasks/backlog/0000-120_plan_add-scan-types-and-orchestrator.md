# Add scan types and orchestrator

## Why
Milestone M2 of PLAN.md. Read only these parts of it: §10.

## What to change
src/lib/scan/types.ts already exists (the ScanResult schema the API validates). Keep it and extend it only if
§10 needs a field it lacks. Add orchestrator.ts with progress events and partial results that produce that ScanResult.

## Done when
Scanning cleared-jetta yields the expected decode listed under Appendix B.1.
