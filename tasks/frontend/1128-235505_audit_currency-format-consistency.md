# Show money the same way on every screen

Severity: Low. Section: PLAN.md §15, §19.

## What's wrong
- `components/format.ts:52` formats with `en-US`, so CAD shows as "CA$". `NewAppraisalForm.tsx:9` uses `en-CA` with the
  narrow symbol, so it shows "$".
- `estimate/page.tsx:103` and `r/[token]/page.tsx:157` print "CA$1,200 - CA$1,800 CAD", repeating the currency.
- `estimate/page.tsx:178` passes the labor rate through the whole-dollar formatter, so 89.50 shows as "$90 per hour".

## What to change
- One locale (`en-CA` when the currency is CAD), drop the trailing currency code, and use `formatPrice` for the labor
  rate. Unit tests for the formatter.

Found by a code audit of origin/main (e8ea1ae) on 2026-11-28. Line numbers are from that commit.
