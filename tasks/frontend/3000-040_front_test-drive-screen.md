# Build the test-drive screen (P1)

## Why
Idea 2 from the team update (PLAN.md v2 §4 P1 item 4, §16.6 S12). The logic is in `src/lib/drive` (orchestrator-owned; read bots/orchestrator.md first).

## What to change
A start/stop recording screen with elapsed time and a few live values. When the drive ends, show the findings in plain words, sorted by severity, each with its evidence. In demo mode, play the scripted drives from `src/lib/sim/drives.ts`.

## Done when
The hero demo drive ends with the finding that P0420 came back during the drive.
