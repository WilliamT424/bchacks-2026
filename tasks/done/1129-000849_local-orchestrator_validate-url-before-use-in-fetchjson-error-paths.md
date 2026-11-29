# Validate URL before use in fetchJson error paths
Size: S
## Why
`fetchJson` promises to throw `LookupUnavailableError` on every failure, but if the caller passes a malformed URL string (e.g. `"not-a-url"` or `""`), the `new URL(url)` calls inside the `catch` and `if (!res.ok)` branches throw an unhandled `TypeError` instead. This breaks the typed-error contract that the rest of `src/lib/enrich/` relies on (see `recalls.ts`, `vpic.ts`). Fixing this is a one-line guard at the top of the function.
## Read first
- `src/lib/enrich/http.ts` (the file to change)
- `src/lib/enrich/recalls.ts` and `src/lib/enrich/vpic.ts` (callers that catch `LookupUnavailableError`)
## What to change
In `src/lib/enrich/http.ts`, add a single guard at the top of `fetchJson` (before the `try` block):

```ts
let host: string;
try {
  host = new URL(url).host;
} catch {
  throw new LookupUnavailableError(`Invalid URL: ${url}`);
}
```

Then replace every `new URL(url).host` in the three existing error messages with the local `host` variable. No other behaviour changes.

Add a unit test file `tests/unit/enrich/http.test.ts` with one test case:

```ts
import { describe, it, expect } from "vitest";
import { fetchJson, LookupUnavailableError } from "../../../src/lib/enrich/http";

describe("fetchJson input validation", () => {
  it("throws LookupUnavailableError (not TypeError) for a malformed URL", async () => {
    await expect(fetchJson("not-a-valid-url")).rejects.toThrow(LookupUnavailableError);
  });
});
```

## Done when
`npm run check` passes (typecheck, lint, and the new test in `tests/unit/enrich/http.test.ts` is green). The test proves that a bad URL produces a `LookupUnavailableError` rather than an uncaught `TypeError`.

## Claimed
By `desktop` at 2026-11-29 00:26.

## Result
Merged from `task/1129-000849_local-orchestrator_validate-url-before-use-in-fetchjson-error-paths_002638` by `desktop`.
