# Fix order builder silently dropping alternatives when recommended offer is null
Size: S
## Why
In `buildOrder`, the offers array is built as `[result.recommended, ...result.alternatives]`. If `result.recommended` is `null`/`undefined` (a valid state per the `PartsResult` shape) but `result.alternatives` contains valid offers, the selection expression

```ts
const offer = offers[override?.offerIndex ?? 0] ?? offers[0] ?? null;
```

evaluates `offers[0]` → `null`, then `null ?? offers[0]` → `null`, then `null ?? null` → `null`. The function returns a line with `unitPrice: null`, supplier `"Unpriced"`, and the "No verified listing yet" note—even though a perfectly good alternative offer exists one slot later. The user sees a missing price and is told to call the parts counter, when the data was right there.

## Read first
- `src/lib/order/order.ts` (the `buildOrder` function, lines ~55–100)
- `src/lib/parts/types.ts` (to confirm `PartsResult.recommended` is nullable and `alternatives` is an array)
- `src/lib/parts/needs.ts` (to see what `listNeeds` returns for `qty`)

## What to change
In `src/lib/order/order.ts`, filter out nullish entries when building the `offers` array so the `??` fallback chain actually reaches a valid offer:

```ts
const offers = result
  ? [result.recommended, ...result.alternatives].filter((o): o is NonNullable<typeof o> => o != null)
  : [];
```

Everything else in the function stays the same.

Add a new test file `tests/unit/order/buildOrder-nullRecommended.test.ts` that:

1. Constructs a minimal `Diagnosis` (one finding, one cause) and a `PartsResult[]` where `recommended` is `null` and `alternatives` contains one valid `PartOffer` with a price in the order currency.
2. Calls `buildOrder` with that input.
3. Asserts the returned order has `unpricedCount === 0`, the single line's `unitPrice` equals the alternative's price, `supplier` is the alternative's supplier (not `"Unpriced"`), and `extPrice` equals `price × qty`.

Use the existing fixture shapes from `src/lib/ai/fixtures/diagnosis/cleared-jetta.json` and `src/lib/parts/fixtures/catalog.json` for realistic values; no network calls.

## Done when
`npm run check` passes (typecheck + lint + all tests). The new test fails on the old code (off-by-one null in the offers array) and passes after the one-line filter fix.

## Claimed
By `desktop` at 2026-11-28 23:44.

## Result
Merged from `task/1128-234217_local-orchestrator_fix-order-builder-silently-dropping-alternatives-w_234404` by `desktop`.
