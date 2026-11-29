# Handle 32-bit BLE UUIDs in parseServiceUuids
Size: S
## Why
`parseServiceUuids` handles 16-bit (4 hex digits) and zero-padded 16-bit (8 hex digits starting with "0000") and 128-bit UUIDs, but silently drops any 8-hex-digit value whose first nibble is 1–3. Those are valid Bluetooth SIG 32-bit UUIDs (range 0x10000000–0x3FFFFFFF). The Web Bluetooth transport (task 2000-010, queued) calls this function to locate the OBD GATT service; if an adapter or phone reports a 32-bit service UUID the transport will never find it and the BLE path breaks. This is a missed edge case in the parser (PLAN.md §8.1, §20).

## Read first
- `src/lib/obd/transports/bleUuids.ts` (the function to fix)
- `tests/unit/obd/bleUuids.test.ts` (existing tests; append the new case here)

## What to change
In `src/lib/obd/transports/bleUuids.ts`, after the existing `else if (/^0000[0-9a-f]{4}$/i.test(uuid))` branch, add one more branch:

```ts
} else if (/^[1-3][0-9a-f]{7}$/i.test(uuid)) {
  // 32-bit Bluetooth SIG UUID (0x10000000 – 0x3FFFFFFF)
  const num = parseInt(uuid, 16);
  result.add(num);
}
```

This catches 8-hex-digit values whose first digit is 1, 2, or 3 (the 32-bit Bluetooth range) that the zero-padded 16-bit check misses.

In `tests/unit/obd/bleUuids.test.ts`, add a test case:

```ts
it("parses a 32-bit Bluetooth SIG UUID (e.g. 0x18000000)", () => {
  const result = parseServiceUuids("18000000");
  expect(result).toContain(0x18000000);
});

it("parses a 32-bit UUID with 0x prefix", () => {
  const result = parseServiceUuids("0x20000000");
  expect(result).toContain(0x20000000);
});

it("still rejects 8-digit values outside the 32-bit Bluetooth range", () => {
  // 0x40000000 is outside the Bluetooth SIG 32-bit range
  const result = parseServiceUuids("40000000");
  expect(result).toHaveLength(0);
});
```

## Done when
`npm run check` passes (typecheck + lint + all Vitest tests green), including the three new assertions above. The existing 16-bit and 128-bit tests still pass unchanged.

## Claimed
By `desktop` at 2026-11-29 00:50.

## Result
Merged from `task/1129-004144_local-orchestrator_handle-32-bit-ble-uuids-in-parseserviceuuids_005004` by `desktop`.
