# Make the cleared-codes wording neutral (AGENTS.md)

Severity: Low. Section: PLAN.md §5, §11.

## What's wrong
AGENTS.md asks for neutral wording about cleared codes.
- `connect/page.tsx:60` shows the hero tag "LOOKS PERFECT... OR IS IT?" (the scenario title in
  `src/lib/sim/scenarios.ts:27`, a bot-owned file) on the cleared-codes car, which hints something is being hidden.
- `verify/TryToCheat.tsx:54,100`: "change it the way a seller might" next to "Erase P0420" ties sellers to erasing codes.

## What to change
- Use neutral copy such as "Recently reset" and "Edit the report and check it". If the scenario title should change,
  ask the orchestrator (it owns `src/lib/sim`).

Found by a code audit of origin/main (e8ea1ae) on 2026-11-28. Line numbers are from that commit.
