# Apply the per-appraisal parts-search cap to explicit needKeys

Severity: Medium. Section: PLAN.md §14.9.

## What's wrong
`src/lib/parts/resolver.ts:145-147`: `PARTS_MAX_NEEDS_PER_APPRAISAL` only applies when `needKeys` is omitted. POST
`/parts` with up to 50 `needKeys` (`parts/route.ts:116`) searches every one (up to 4 paid web searches each), and
repeat calls are unlimited.

## What to change
- Cap `needKeys` to the limit (and/or count needs already searched for the appraisal). Test with 30 keys in mock mode:
  at most 8 are searched.

Found by a code audit of origin/main (e8ea1ae) on 2026-11-28. Line numbers are from that commit.
