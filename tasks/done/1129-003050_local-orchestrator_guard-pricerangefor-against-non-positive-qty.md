# Guard priceRangeFor against non-positive qty
Size: S
## Why
`priceRangeFor` in `src/lib/parts/rank.ts` multiplies unit prices by `qty` without checking that `qty` is positive. Passing `0` yields `{low: 0, high: 0}` (implies the part is free) and passing a negative number yields negative prices—both are nonsensical outputs for a price range shown to a customer. A one-line guard returning `null` (the same signal the function already uses for "no usable data") keeps the contract honest and is trivially testable.

## Read first
- `src/lib/parts/rank.ts` — the function to change (last export, lines ~113-122)
- `src/lib/parts/types.ts` — `PartOffer` and `PartPrice` shapes so the test fixtures are correct

## What to change
In `src/lib/parts/rank.ts`, at the top of `priceRangeFor`, before the `prices` filter, add:

```ts
if (!Number.isFinite(qty) || qty <= 0) return null;
```

No other lines change. The function's existing `null` return for "no matching prices" already signals "nothing to show," so callers that handle `null` will simply hide the range—same path as today's empty-currency case.

## Done when
`npm run check` passes, including a new unit test at `tests/unit/parts/rank.test.ts` that:

1. Calls `priceRangeFor` with two offers priced in USD and `qty = 2`, asserts `{low, high, currency}` are the expected doubled values.
2. Calls `priceRangeFor` with the same offers and `qty = 0`, asserts the result is `null`.
3. Calls `priceRangeFor` with the same offers and `qty = -3`, asserts the result is `null`.
4. Calls `priceRangeFor` with the same offers and `qty = NaN`, asserts the result is `null`.

## Claimed
By `desktop` at 2026-11-29 00:44.

## Result
Merged from `task/1129-003050_local-orchestrator_guard-pricerangefor-against-non-positive-qty_004418` by `desktop`.
