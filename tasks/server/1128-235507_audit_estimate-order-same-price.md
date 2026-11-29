# Make the estimate and the parts order agree on each line's price

Severity: Low. Section: PLAN.md §15.

## What's wrong
`src/lib/estimate/estimate.ts:116` vs `src/lib/order/order.ts:66-67`: if the chosen offer has no price or another
currency, the estimate falls back to another offer's price while the order shows the line as Unpriced. Rounding also
differs: the estimate does `cents(price) * qty`, the order `toCents(price * qty)` (0.125 x 4 gives $0.52 vs $0.50).
The workers just changed `order.ts` on `overnight` (task fix-order-builder-silently-dropping-alternatives).

## What to change
- One shared helper that picks the offer's price and rounds it, used by both. Unit test with the numbers above.

Found by a code audit of origin/main (e8ea1ae) on 2026-11-28. Line numbers are from that commit.
