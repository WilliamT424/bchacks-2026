# Unit tests for OBD readiness-monitor decoder
Size: S
## Why
Priority 3 (PLAN.md §20): missing tests for decoders. `src/lib/obd/monitors.ts` decodes the readiness-monitor bitfield from PID 01/02 responses but has no dedicated unit test. A silent bit-shift regression would misreport which emission systems are "not ready," breaking the cleared-jetta red-flag narrative and the demo.
## Read first
- `src/lib/obd/monitors.ts` – the decoder under test (bit layout, return shape)
- `src/lib/obd/pids.ts` – how the raw hex byte is handed to the monitor decoder
- `tests/unit/obd/` – existing test file conventions (imports, `describe`/`it` style, vitest globals)
## What to change
Create **`tests/unit/obd/monitors.test.ts`** with at least four cases that import the public decode function from `src/lib/obd/monitors.ts`:

1. **All ready** – feed the full bitmask the code treats as "all set" (read the constant or compute it from the bit layout). Assert every monitor name is in the ready list and the not-ready list is empty.
2. **Catalyst only not ready** – clear only the catalyst bit (bit 0 per OBD spec). Assert `catalyst` (or the code's label) is in not-ready and all other monitors are in ready.
3. **Mid-range value `0x0F`** – assert the exact ready/not-ready split matches the bit layout defined in `monitors.ts` (compare as sets, order-insensitive).
4. **Zero `0x00`** – assert every monitor is in not-ready and ready is empty.

Each assertion compares the returned `ready` / `notReady` (or equivalent field names from the source) arrays against the expected monitor-name strings.

Do not modify any file in `src/`.
## Done when
`npx vitest run tests/unit/obd/monitors.test.ts` exits 0 with all tests passing, and `npm run check` (typecheck + lint + full test suite) is green.
