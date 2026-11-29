# Small server fixes: __proto__ in verify, parts cache currency, bad stored JSON

Severity: Low. Section: PLAN.md §14.9, §17, docs/signed-report.md.

## What's wrong
- `src/app/api/reports/verify/route.ts:573`: `z.record` drops a `__proto__` own key, so a valid report plus
  `"__proto__":{...}` verifies on the server while the in-browser check rejects it. No signed field can change.
- `src/lib/parts/cache.ts:130`: the cache key leaves out the currency; changing `CURRENCY` without the region returns
  24 h of offers in the old currency, which the estimate treats as unpriced.
- `src/lib/db/signedReports.ts:51`: a stored row that isn't valid JSON throws `SyntaxError`, so the caller gets
  `internal_error` instead of `stored_data_invalid`.
- `src/lib/units.ts` is unused, and its metric `formatDistance` doesn't round.

## What to change
- Validate `payload` as `z.unknown()` and let `SignedReportPayloadSchema` reject it (or refuse `__proto__`,
  `constructor`, `prototype` keys); add `q.currency` to the cache key; catch the parse error; delete `units.ts` if
  nothing needs it.

Found by a code audit of origin/main (e8ea1ae) on 2026-11-28. Line numbers are from that commit.
