# add-minimal-pid-decoder-with-error-handling

## Why
The failed task `add-pid-decoders` resulted in no files changed, but safety rules require read-only OBD handling of unknown PIDs without crashing the demo flow. Priority 3 mandates missing tests for parsers/decoders. This smaller sub-task implements one critical decoder (e.g., Engine RPM) with a safe fallback and unit tests to ensure robustness before full expansion (§8.6).

## What to change
Create `src/lib/obd/pids.ts` with a map for supported PIDs returning safe objects; add logic that returns an "unknown" object if a PID is not in the map (no crash). Write unit tests in `src/lib/obd/__tests__/pids.spec.ts` covering valid inputs and invalid/unmapped PIDs.

## Done when
Vitest runs successfully with 100% coverage on the new decoder logic; no exceptions thrown for unknown PIDs; file structure matches §8.6 requirements.
