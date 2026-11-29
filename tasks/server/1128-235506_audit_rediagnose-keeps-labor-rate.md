# Keep the labor rate and reserve choice when re-diagnosing

Severity: Low. Section: PLAN.md §15.

## What's wrong
`diagnose/route.ts:73`: when manual lines exist the selection is rebuilt as
`{selectedCauses, orderOverrides:{}, manualLines}`, so a dealer's `laborRate: 200` silently reverts to `LABOR_RATE`
(150) and `includeReserve: false` follows the red flags again.

## What to change
- Carry `laborRate` and `includeReserve` over. Integration test.

Found by a code audit of origin/main (e8ea1ae) on 2026-11-28. Line numbers are from that commit.
