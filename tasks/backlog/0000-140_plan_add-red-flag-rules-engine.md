# Add red-flag rules engine

## Why
Milestone M2 of PLAN.md. Read only these parts of it: §11.

## What to change
Add src/lib/rules/redflags.ts, taking the ScanResult from src/lib/scan/types.ts. Then wire it into
src/app/api/_lib/redflags.ts, which returns an empty list until the engine exists.

## Done when
Each rule is tested under, at and over its threshold.

## Orchestrator note
The backend session says it is building this on branch `backend/handoff` (docs/frontend-handoff.md §5). Held here; check that branch before handing it to a bot.
