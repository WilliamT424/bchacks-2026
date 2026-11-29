# Add config, units and money helpers

## Why
Milestone M0 of PLAN.md. Read only these parts of it: §19, §11 (units note), §15.4 (rounding).

## What to change
Add src/lib/config.ts (zod, fails fast), units.ts and money.ts (integer cents).

## Done when
Unit tests pass, including 15 km shown as 9 miles.

## Result
Merged by hand after fixing tests/unit/config.test.ts.
