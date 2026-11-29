# Unit tests for AI cache helpers (stableStringify, cacheKey, read/writeAiCache)
Size: S
## Why
`src/lib/ai/cache.ts` (PLAN.md §13.3, §17.1) exports four functions with no existing test coverage. `stableStringify` and `cacheKey` are pure and easy to verify; `readAiCache`/`writeAiCache` need a lightweight db mock. Adding tests now prevents regressions in the AI response cache that the demo diagnosis path depends on.

## Read first
- `src/lib/ai/cache.ts` — the file under test (all four exports)
- `src/lib/db/json.ts` — `encodeJson` / `decodeJsonLenient` signatures used by read/write
- `src/lib/db/schema.ts` — `aiCache` table shape (columns: key, kind, json, createdAt, expiresAt)
- `tests/unit/` — existing test layout and import style (Vitest, `import { describe, it, expect, vi } from "vitest"`)

## What to change
Create **one new file**: `tests/unit/ai/cache.test.ts`.

Mock the `server-only` module and the `db` object so the import of `cache.ts` succeeds in Vitest:

```ts
vi.mock("server-only", () => ({}));
```

For `readAiCache` / `writeAiCache`, build a minimal `db` stub:

```ts
function makeDb(row?: Record<string, unknown>) {
  const inserted: Record<string, unknown>[] = [];
  const db = {
    select: () => ({ from: () => ({ where: () => ({ get: () => row }) }) }),
    insert: () => ({
      values: (v: Record<string, unknown>) => ({
        onConflictDoUpdate: (_o: unknown) => ({ run: () => { inserted.push(v); } }),
      }),
    }),
  };
  return { db, inserted };
}
```

Write these test groups:

**`stableStringify`**
- Normal object → keys sorted alphabetically: `{b:2, a:1}` → `'{"a":1,"b":2}'`
- Nested objects sort at every level: `{z:{y:2,x:1}, a:0}` → `'{"a":0,"z":{"x":1,"y":2}}'`
- Arrays preserve order, objects inside arrays still sort: `[{b:1,a:2}, 3]` → `'[{"a":2,"b":1},3]'`
- `undefined` values are dropped: `{a:1, b:undefined}` → `'{"a":1}'`
- `null` is kept: `{a:null}` → `'{"a":null}'`
- Primitives: `"hi"` → `'"hi"'`, `42` → `'42'`, `true` → `'true'`, `null` → `'null'`
- Empty object → `'{}'`, empty array → `'[]'`
- Deeply nested (3+ levels) with mixed types and undefined at inner levels

**`cacheKey`**
- Deterministic: calling twice with the same object yields the same 64-char hex string
- Key-order invariance: `cacheKey({a:1,b:2})` === `cacheKey({b:2,a:1})`
- Different values produce different keys
- Output matches `/^[0-9a-f]{64}$/`

**`readAiCache`**
- Returns the decoded value when a non-expired row exists (mock `decodeJsonLenient` via `vi.mock("../db/json")` or inline)
- Returns `null` when no row is found (`row` is `undefined`)
- Returns `null` when the row is expired (`expiresAt` ≤ `now`)
- Returns `null` when the row is exactly at the expiry boundary

**`writeAiCache`**
- Calls `db.insert(...).values(...).onConflictDoUpdate(...).run()` with correct `key`, `kind`, `createdAt`, and `expiresAt` (= `now + ttlMs`)
- `json` field is the result of `encodeJson(schema, value)` (assert it is a string)
- `onConflictDoUpdate` target is `aiCache.key`

## Done when
`npm run check` passes (typecheck + lint + `vitest run tests/unit/ai/cache.test.ts` shows all tests green, 0 failures).

## Claimed
By `desktop` at 2026-11-29 01:00.

## Result
Merged from `task/1129-005601_local-orchestrator_unit-tests-for-ai-cache-helpers-stablestringify-ca_010057` by `desktop`.
