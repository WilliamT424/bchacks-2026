# Add red-flag rules engine

## Why
Milestone M2 of PLAN.md. Read only these parts of it: §11.

## What to change
Add src/lib/rules/redflags.ts, taking the ScanResult from src/lib/scan/types.ts. Then wire it into
src/app/api/_lib/redflags.ts, which returns an empty list until the engine exists.

## Done when
Each rule is tested under, at and over its threshold.

<<<<<<<< HEAD:tasks/backlog/0000-140_plan_add-red-flag-rules-engine.md
## Orchestrator note
The backend session says it is building this on branch `backend/handoff` (docs/frontend-handoff.md §5). Held here; check that branch before handing it to a bot.
========
## Result
Built by hand on branch backend/handoff: src/lib/rules/redflags.ts (all §11 rules), wired into
src/app/api/_lib/redflags.ts. Tests: tests/unit/rules/redflags.test.ts (under, at and over each threshold).
>>>>>>>> origin/claude/hackathon-frontend-setup-4tr7zv:tasks/done/0000-140_plan_add-red-flag-rules-engine.md
