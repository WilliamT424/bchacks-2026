# Cap request body size on the public routes

Severity: Medium. Section: PLAN.md §18.

## What's wrong
`src/app/api/_lib/http.ts:73-82`: `readJson` does `await req.text()` with no limit, and `ScanResultSchema`
(`src/lib/scan/types.ts:69-107`: `dtcs`, `rawLog`, `ecus`, `supportedPids`) and the verify `payload` record have no
`.max()`. POST `/api/reports/<id>/compare` and `/api/reports/verify` are public (no PIN), so a multi-megabyte body is
buffered and parsed in full.

## What to change
- Check `content-length` and the text length in `readJson` (about 1 MB; more only for the odometer photo route), with
  a catalog error such as `payload_too_large` (413).
- Add `.max()` to the scan arrays (the orchestrator already caps `rawLog` at 300 lines). `src/lib/scan` is bot-owned:
  tell the orchestrator, or make that part a bot task.

Found by a code audit of origin/main (e8ea1ae) on 2026-11-28. Line numbers are from that commit.
