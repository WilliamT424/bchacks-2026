# Unit test for OBD read-only guard allowlist
Size: S
## Why
PLAN.md §5 mandates a read-only OBD allowlist, and §8.10 requires the guard to reject any write, actuator, or clear-code command before it reaches the transport. `src/lib/obd/guard.ts` exists but has no unit test in the done or queued lists. A regression here would let a bot issue a write command to a real ECU, violating the safety contract. This is priority 3 (missing tests for decoders/guards) and protects the demo path.

## Read first
- `src/lib/obd/guard.ts` — the function(s) that check a command or PID against the allowlist; note the exact export name, parameter types, and return type (boolean vs. throwing).
- `src/lib/obd/errors.ts` — to see whether the guard throws a `BusError`/`GuardError` or returns a boolean, so the test asserts the right shape.
- `tests/unit/obd/` — confirm no existing `guard.test.ts` is present.

## What to change
Create **one** new file: `tests/unit/obd/guard.test.ts`.

The test must cover at least these cases (adapt to the actual API you find in `guard.ts`):

1. **Allowed reads** – PIDs `01`, `02`, `03`, `06`, `07`, `0B`, `0E`, `10`, `11`, `1C`, `41`, `42`, `43` pass the guard.
2. **Blocked writes / actuator / clear** – commands `14` (write PID), `2E` (write data by PID), `2F` (IO control), `04` (clear DTCs), `83` (read pending DTCs is read, but `04` is the clear) are rejected.
3. **Unknown / malformed input** – an empty string, a non-hex string like `"ZZ"`, or a 3-byte command are rejected (or throw, per the API).
4. **Boundary** – a valid 2-byte read command with a trailing space (e.g. `"01 "`) is still accepted if the guard trims, or rejected if it doesn't; assert whichever the implementation does.

Use `import { describe, it, expect } from "vitest"`. No network, no fixtures beyond inline strings.

## Done when
`npm run check` passes: typecheck clean, lint clean, and the new `tests/unit/obd/guard.test.ts` suite reports all tests green (≥ 4 `it` blocks, at least one asserting a blocked command throws or returns `false`).
