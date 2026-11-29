# Throw away a diagnosis or parts result that finished after newer edits

Severity: Medium. Section: PLAN.md §13, §14, §17.

## What's wrong
`src/app/api/appraisals/[id]/diagnose/route.ts:64-78` and `parts/route.ts:120-136` read the appraisal, wait for the AI
(up to 2x45 s for diagnosis, 40 s per part lookup when live), then write results built from the copy they read first.
PUT `/vehicle` or PUT `/scan` during that wait clears the diagnosis, but the old request then writes a diagnosis for
the previous scan, with status `diagnosed`. Same for POST `/parts` racing PUT `/selection`: the estimate and order no
longer match the stored selection.

## What to change
- Re-read the appraisal after the await and drop the write if `updatedAt` (or `scan.finishedAt`) changed, or do a
  compare-and-set on `updatedAt` in the db layer.
- Integration tests for both races.

Found by a code audit of origin/main (e8ea1ae) on 2026-11-28. Line numbers are from that commit.
