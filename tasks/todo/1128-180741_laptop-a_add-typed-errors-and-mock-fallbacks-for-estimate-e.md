# Add typed errors and mock fallbacks for estimate edge cases

## Why
`add-estimate-calculation` is in Done, but unit tests (`add-unit-tests-for-estimate-calculation-logic`) likely cover happy paths only. Priority #4 requires typed errors and fallbacks for error branches. Demo flow breaks if parts/price data is missing or invalid in the estimate module (e.g., null price).
## What to change
In `src/lib/estimate.ts`, define a specific error type (e.g., `MissingPartError`) extending the base error union. Add test fixtures with `null` prices and empty part lists. Ensure calculation returns typed errors instead of crashing on these inputs.
## Done when
TypeScript compiles; new Vitest cases pass for null price, NaN, and missing parts scenarios; estimate function returns typed error object instead of throwing generic errors on bad input.
