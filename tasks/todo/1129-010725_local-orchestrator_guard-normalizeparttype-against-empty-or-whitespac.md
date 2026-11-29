# Guard normalizePartType against empty or whitespace-only input
Size: S
## Why
`normalizePartType("")` or `normalizePartType("   ")` currently falls through to the "other" fallback with `name: ""` (an empty string). Downstream code that displays `entry.name` in a parts list or report would render a blank cell. A one-line guard that substitutes a stable, non-empty label keeps the contract "name is always a visible string" without changing any valid-input behaviour. (PLAN.md §14.3)
## Read first
- `src/lib/parts/taxonomy.ts` (the file to change)
- `src/lib/parts/types.ts` (to confirm the `TaxonomyEntry` shape)
## What to change
In `src/lib/parts/taxonomy.ts`, at the top of `normalizePartType`, add a guard:

```ts
const trimmed = partType.trim();
if (!trimmed) {
  return {
    entry: { id: "other", name: "Unspecified", synonyms: [], searchKeywords: [], oemPreferredDefault: false, notes: [] },
    taxonomyMatch: false,
  };
}
```

Then use `trimmed` (instead of the raw `partType`) for the rest of the function body so the `exact`/`contained` lookups and the fallback `name` all see the trimmed value. No other logic changes.

Add a unit test in `tests/unit/parts/taxonomy.test.ts` (create the file if it does not exist) with at least these cases:

```ts
import { describe, it, expect } from "vitest";
import { normalizePartType } from "../../../src/lib/parts/taxonomy";

describe("normalizePartType – empty input guard", () => {
  it("returns a non-empty name for an empty string", () => {
    const { entry, taxonomyMatch } = normalizePartType("");
    expect(taxonomyMatch).toBe(false);
    expect(entry.id).toBe("other");
    expect(entry.name).toBe("Unspecified");
    expect(entry.name.length).toBeGreaterThan(0);
  });

  it("returns a non-empty name for whitespace-only input", () => {
    const { entry, taxonomyMatch } = normalizePartType("   \t  ");
    expect(taxonomyMatch).toBe(false);
    expect(entry.name).toBe("Unspecified");
  });

  it("still matches a known type with surrounding whitespace", () => {
    const { entry, taxonomyMatch } = normalizePartType("  O2 sensor  ");
    expect(taxonomyMatch).toBe(true);
    expect(entry.id).not.toBe("other");
  });
});
```

## Done when
`npm run check` passes (typecheck + lint + all Vitest tests), including the three new cases above.
