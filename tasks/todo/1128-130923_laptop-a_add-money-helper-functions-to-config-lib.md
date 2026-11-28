# add-money-helper-functions-to-config-lib

## Why
The demo flow requires accurate price display and estimate math (PLAN.md §15). The previous failed task `add-config-units-and-money-helpers` didn't complete - the config validation tests show failures in the check output. This smaller version focuses only on money helpers to unblock the estimate page.

## What to change
Create `src/lib/config/money.ts` with currency formatting, price comparison utilities, and simple arithmetic helpers (addition/subtraction for estimates). Add exports to `src/lib/config/index.ts`. Keep under 80 lines. No AI calls, no network tests.

## Done when
- Money module passes unit tests (format USD correctly, compare prices, calculate estimate deltas)
- Demo estimate page displays formatted numbers without errors
- Typecheck and lint pass; npm run check succeeds
