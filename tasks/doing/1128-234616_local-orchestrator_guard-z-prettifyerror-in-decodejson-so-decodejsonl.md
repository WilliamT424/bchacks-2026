# Guard `z.prettifyError` in `decodeJson` so `decodeJsonLenient` never sees a non-StoredDataError
Size: S
## Why
`decodeJson` formats schema failures with `z.prettifyError(parsed.error)`. If that helper is absent in the installed zod v4 build or throws on an unusual error shape, the resulting `TypeError` is **not** a `StoredDataError`, so `decodeJsonLenient` re-throws it (its `catch` only swallows `StoredDataError`). That breaks the stated contract—"one bad row can't break a whole list or page"—and turns a single corrupt row into a 500 on the entire list endpoint. The fix is to guarantee `decodeJson` only ever throws `StoredDataError`, and to add the module's first unit tests so the error paths are pinned.

## Read first
- `src/lib/db/json.ts` (the file to change)
- `src/lib/db/schemas.ts` (pick one real schema to use in tests)
- `tests/unit/` (confirm no existing `db/json` test directory)

## What to change
1. In `src/lib/db/json.ts`, replace the bare `z.prettifyError(parsed.error)` call with a safe helper:

```ts
function formatZodError(err: z.ZodError): string {
  try {
    return z.prettifyError(err);
  } catch {
    return err.issues.map((i) => i.message).join("; ");
  }
}
```

Then use `formatZodError(parsed.error)` in the `StoredDataError` constructor. This guarantees `decodeJson` only throws `StoredDataError` regardless of the zod build.

2. Create `tests/unit/db/json.test.ts` with at least these cases:
   - `decodeJson` returns `null` when `text` is `null`.
   - `decodeJson` throws `StoredDataError` (not a bare `TypeError`) when `text` is `"not json"`.
   - `decodeJson` throws `StoredDataError` when the envelope has `schemaVersion: 99`.
   - `decodeJson` throws `StoredDataError` when the inner data fails the schema (use a simple `z.object({ x: z.string() })` and feed `{"schemaVersion":1,"data":{"x":42}}`).
   - `decodeJsonLenient` returns `null` (does **not** throw) for the same bad-data case above.
   - `encodeJson` → `decodeJson` round-trips a value through a `z.object({ name: z.string() })` schema.

## Done when
`npm run check` passes (typecheck + lint + `vitest run tests/unit/db/json.test.ts` green). The new test file contains at least the six cases above and asserts `err instanceof StoredDataError` for every throw path.

## Claimed
By `desktop` at 2026-11-28 23:47.
