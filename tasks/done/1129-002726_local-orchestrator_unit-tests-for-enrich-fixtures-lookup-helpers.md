# Unit tests for enrich fixtures lookup helpers
Size: S
## Why
`src/lib/enrich/fixtures/index.ts` exports three small pure functions (`recallKey`, `vpicFixtureFor`, `recallFixtureFor`) that the enrich pipeline and the demo VIN/recall routes depend on (PLAN.md §12). No test currently covers them. A typo in the key format or a missing `.toUpperCase()` would silently break the demo's "cleared-jetta" recall lookup with no test signal.

## Read first
- `src/lib/enrich/fixtures/index.ts` (the file under test – all three exports)
- `src/lib/enrich/fixtures/vpic/cleared-jetta.json` (to grab the exact VIN string)
- `src/lib/enrich/fixtures/recalls/cleared-jetta.json` (to grab the exact `make`, `model`, `modelYear` values)
- `src/lib/enrich/fixtures/vpic/clean-civic.json` (second VIN for a positive case)
- `src/lib/enrich/fixtures/recalls/clean-civic.json` (second recall for a positive case)
- `tests/unit/` (existing test layout and import style)

## What to change
Create **one new file**: `tests/unit/enrich/fixtures.test.ts`.

Import the three functions from `../../../src/lib/enrich/fixtures/index`. Write Vitest `describe` blocks:

**`recallKey`**
- Normal: `recallKey("Volkswagen", "Jetta", 2019)` equals `"volkswagen|jetta|2019"`.
- Whitespace: `recallKey("  VW  ", "  Jetta  ", " 2019 ")` equals `"vw|jetta|2019"`.
- Year as string: `recallKey("Toyota", "Camry", "2021")` equals `"toyota|camry|2021"`.
- Empty strings: `recallKey("", "", 0)` equals `"||0"` (no throw).

**`vpicFixtureFor`**
- Normal: pass the VIN read from `vpic/cleared-jetta.json` (`.Results[0].VIN`); expect a non-null object whose `Results[0].VIN` matches.
- Case-insensitive: pass the same VIN lower-cased; expect the same fixture back.
- Unknown VIN: `"1HGCM82633A004352"` (or any VIN not in the four fixtures); expect `null`.
- Empty string: expect `null`.

**`recallFixtureFor`**
- Normal: use the `make`, `model`, `Number(modelYear)` from `recalls/cleared-jetta.json`; expect a non-null object with matching `make`/`model`.
- Case-insensitive: pass `"volkswagen"` / `"jetta"` (lower-case); expect the same fixture.
- Unknown combination: `"Honda", "Civic", 1995`; expect `null`.
- Empty strings: `recallFixtureFor("", "", 0)`; expect `null`.

Use `expect(...).toBeNull()` / `expect(...).not.toBeNull()` and `expect(...).toEqual(...)` as appropriate. No network, no mocks beyond the JSON imports the module already does.

## Done when
`npm run check` passes (typecheck + lint + `vitest run tests/unit/enrich/fixtures.test.ts` shows all tests green).

## Claimed
By `desktop` at 2026-11-29 00:38.

## Result
Merged from `task/1129-002726_local-orchestrator_unit-tests-for-enrich-fixtures-lookup-helpers_003834` by `desktop`.
