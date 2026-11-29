# Add Unit Test for OBD Response Parser Validation

## Why
Priority 3 explicitly requires missing tests for parsers/decoders to prevent crashes on malformed data. While queued tasks cover rules (`add-unit-tests-for-red-flag...`) and estimates, the initial parsing layer (transport -> domain) is not yet tested. As mock car responses evolve (`add-cleared-code-metadata`), untested parsers risk breaking the demo flow if they throw unhandled exceptions on missing fields or unexpected JSON structures.

## What to change
Create `tests/unit/obd-parser.test.ts`. Add two test cases: 1. Validate correct parsing of standard "cleared-jetta" mock response (assert internal model matches expected DTCs). 2. Test error state for malformed input (e.g., missing `dtcs` key or invalid JSON string), ensuring the parser returns a safe empty object or throws a caught error rather than crashing the app. Verify no unhandled promise rejections occur in CI.

## Done when
- File `tests/unit/obd-parser.test.ts` exists and runs green (`npm run check`).
- Tests cover both valid input (happy path) and invalid input (graceful degradation).
