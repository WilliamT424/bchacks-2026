# Add trouble code and monitor decoders

## Why
Milestone M1 of PLAN.md. Read only these parts of it: §8.7, §8.8.

## What to change
Add dtc.ts and monitors.ts.

## Done when
Tests cover the examples in §8.7 and the hero 0101 bytes in §20.3.

## Result
Merged from `task/0000-080_plan_add-trouble-code-and-monitor-decoders_162818`.

## Orchestrator review
Reverted on 2026-11-28. The task asked for `src/lib/obd/dtc.ts` (byte decoding, §8.7) and `monitors.ts` (§8.8). The agent built a code lookup table in `src/lib/rules/dtc.ts` with invented costs and placeholder part numbers (§5.2) and no monitor decoder. The orchestrator implements §8.7 and §8.8 itself.
