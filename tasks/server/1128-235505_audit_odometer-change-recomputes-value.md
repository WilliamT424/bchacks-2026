# Recompute an estimated trade-in value when the odometer is corrected

Severity: Low. Section: PLAN.md §15.

## What's wrong
- `src/app/api/appraisals/[id]/route.ts:200-209`: PATCH re-runs the estimate only when `baseValueCents` changes.
  With no entered value, the base comes from `estimateVehicleValue(odometerKm)` (`recompute.ts:436`), so correcting a
  typo of 180890 to 18089 keeps the 180,890 km mileage adjustment in `tradeIn.base`, `suggested` and `baseNotes`.
- `src/lib/estimate/value.ts:371`: `baseNotes` says "180,890 km" even when `UNITS=imperial`.

## What to change
- Also recompute when `userOdometerKm` changes and an estimate exists, and update docs/api.md (it says the estimate is
  kept). Use `distanceText(km, units)` in `baseNotes`.

Found by a code audit of origin/main (e8ea1ae) on 2026-11-28. Line numbers are from that commit.
