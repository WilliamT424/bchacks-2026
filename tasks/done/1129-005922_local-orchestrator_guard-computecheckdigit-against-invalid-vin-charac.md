# Guard computeCheckDigit against invalid VIN characters
Size: S
## Why
`computeCheckDigit` documents "Assumes a valid format" but enforces nothing. If a caller passes a VIN containing I, O, or Q (or any non-alphanumeric), `TRANSLITERATION[ch]` is `undefined`, the sum becomes `NaN`, and the function silently returns `"NaN"`. A clear `RangeError` at the top of the function turns a confusing silent failure into an immediate, debuggable one. This is a stronger-input-validation + better-error-message improvement with no behaviour change for valid inputs.
## Read first
- `src/lib/obd/vin.ts` (the whole file, ~60 lines)
- `tests/unit/obd/` (to see existing test naming and import style)
## What to change
In `src/lib/obd/vin.ts`, add a guard as the first statement inside `computeCheckDigit`:

```ts
if (!isValidVinFormat(vin)) {
  throw new RangeError(
    `computeCheckDigit: expected 17 chars from the VIN alphabet (no I, O, Q); got "${vin}"`,
  );
}
```

No other changes to the file. Do not alter `isCheckDigitValid` (it already checks format before calling `computeCheckDigit`, so valid callers are unaffected).

Create `tests/unit/obd/vin-checkdigit-guard.test.ts` with two cases:

1. **Throws on a VIN containing "I":** call `computeCheckDigit("12I34567890123456")` and assert it throws a `RangeError` whose message includes `"VIN alphabet"`.
2. **Still returns the correct digit for a valid VIN:** call `computeCheckDigit("1FTFW1E52CFD10804")` (a known-valid Ford VIN) and assert the result is a single character matching `/^[0-9X]$/`.

## Done when
`npm run check` passes (typecheck, lint, and the new test in `tests/unit/obd/vin-checkdigit-guard.test.ts` is green).

## Claimed
By `desktop` at 2026-11-29 01:05.

## Result
Merged from `task/1129-005922_local-orchestrator_guard-computecheckdigit-against-invalid-vin-charac_010513` by `desktop`.
