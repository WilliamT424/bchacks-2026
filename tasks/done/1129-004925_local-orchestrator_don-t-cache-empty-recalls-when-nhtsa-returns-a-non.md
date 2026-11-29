# Don't cache empty recalls when NHTSA returns a non-standard response body
Size: S
## Why
In `getRecalls` (live path), the code calls `mapRecalls(await fetchJson(...), "nhtsa")` and then unconditionally upserts the result into `recall_cache`. `mapRecalls` returns `[]` for *any* body that lacks a `results` array—including error payloads like `{"error":"vehicle not found"}` that NHTSA can return with HTTP 200. That empty array is then cached for 24 h, so the user sees "no recalls" when the API actually failed. The stale-cache fallback in the `catch` block never triggers because no exception was thrown. (PLAN.md §12.2, §20)

## Read first
- `src/lib/enrich/recalls.ts` (the file to change)
- `src/lib/enrich/http.ts` (to confirm `LookupUnavailableError` is exported and its constructor signature)
- `src/lib/enrich/types.ts` (Recall type)
- `tests/unit/enrich/` (existing test layout for naming)

## What to change
1. In `src/lib/enrich/recalls.ts`, in the live-mode `try` block of `getRecalls`, add a guard **before** calling `mapRecalls`:

```ts
const body = await fetchJson(`https://api.nhtsa.gov/recalls/recallsByVehicle?${params}`);
if (!body || typeof body !== "object" || !Array.isArray((body as Record<string, unknown>).results)) {
  throw new LookupUnavailableError("NHTSA recalls API returned an unexpected response shape");
}
const recalls = mapRecalls(body, "nhtsa");
```

This makes the stale-cache fallback (`catch` → `LookupUnavailableError` → return `cached`) kick in when the API is unhelpful, instead of silently caching `[]`.

2. Add a unit test at `tests/unit/enrich/recalls-unexpected-body.test.ts`:
   - Mock `fetchJson` (via `vi.mock("./http")` or the equivalent path) to resolve with `{ error: "vehicle not found" }` (no `results` key).
   - Call `getRecalls({ make: "VW", model: "Jetta", year: 2019 }, { mode: "live", db: fakeDb })` where `fakeDb` has no cached row.
   - Assert the call **rejects** with a `LookupUnavailableError` (i.e. it does NOT resolve to `[]`).
   - Second case: same mock, but `fakeDb` has a stale cached row with two recalls. Assert the call **resolves** to those two recalls (stale fallback).

## Done when
`npm run check` passes (typecheck + lint + all tests green), including the new `tests/unit/enrich/recalls-unexpected-body.test.ts` which would have failed before the guard was added.

## Claimed
By `desktop` at 2026-11-29 00:58.

## Result
Merged from `task/1129-004925_local-orchestrator_don-t-cache-empty-recalls-when-nhtsa-returns-a-non_005818` by `desktop`.
