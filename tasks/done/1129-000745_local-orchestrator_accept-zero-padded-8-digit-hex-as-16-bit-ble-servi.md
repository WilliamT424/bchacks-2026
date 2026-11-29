# Accept zero-padded 8-digit hex as 16-bit BLE service UUID
Size: S
## Why
`parseServiceUuids` only recognises a 16-bit UUID when the hex part is exactly 4 characters (after stripping an optional `0x`). Many BLE tooling outputs and config files write 16-bit GATT service UUIDs as 8 zero-padded hex digits (e.g. `"00001800"` or `"0x00001800"`). Today that entry falls through both the 128-bit regex and the 4-hex-digit check and is **silently dropped**, so the Web Bluetooth transport never requests that service. This is a missed edge case in the parser (PLAN.md §8, §20 testing).

## Read first
- `src/lib/obd/transports/bleUuids.ts` (the function under fix)
- `tests/unit/obd/` (existing test layout and naming convention)

## What to change
1. In `src/lib/obd/transports/bleUuids.ts`, extend the 16-bit branch so that after stripping an optional `0x` prefix, a value of **4 or 8** lowercase hex digits is accepted. For the 8-digit form, take the low 16 bits (`parseInt(uuid.slice(-4), 16)`) so `"00001800"` → `6144` and `"0x00001800"` → `6144`. Keep the existing 4-digit path unchanged. Do **not** accept 12-digit or other lengths.

2. Add a new test file `tests/unit/obd/bleUuids.test.ts` with at least these cases:
   - `"1800"` → `[0x1800]` (existing behaviour, regression guard)
   - `"0x1800"` → `[0x1800]` (existing behaviour)
   - `"00001800"` → `[0x1800]` (the new 8-digit form)
   - `"0x00001800"` → `[0x1800]` (8-digit with prefix)
   - `"1800,00001800"` → `[0x1800]` (dedup: both forms collapse to one entry)
   - `"00001800,00001801"` → `[0x1800, 0x1801]`
   - `"00000000"` → `[0]` (valid parse; caller validates range)
   - `"12345678"` → `[]` (8 digits but NOT zero-padded 16-bit; must be ignored)
   - `"00001800-0000-1000-8000-00805f9b34fb"` → `["00001800-0000-1000-8000-00805f9b34fb"]` (128-bit still works)
   - `undefined` → `[]`
   - `""` → `[]`
   - `"  ,  "` → `[]`

## Done when
`npm run check` passes (typecheck + lint + all Vitest tests green), including the new `tests/unit/obd/bleUuids.test.ts`. The 8-digit zero-padded cases that previously returned `[]` now return the correct 16-bit number, and the 128-bit and 4-digit paths are unchanged.

## Claimed
By `desktop` at 2026-11-29 00:12.

## Result
Merged from `task/1129-000745_local-orchestrator_accept-zero-padded-8-digit-hex-as-16-bit-ble-servi_001239` by `desktop`.
