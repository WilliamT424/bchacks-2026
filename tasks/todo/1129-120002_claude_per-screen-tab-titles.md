# Give each screen its own browser tab title
Size: S

GitHub issue #102.

## Why
Every screen is titled "Trade-In Truth", so tabs and history entries can't be told apart.

## Read first
- `src/app/layout.tsx`: `export const metadata` with `title: "Trade-In Truth"`.
- The fixed test below.

## How to work
- Write files with your file-writing tool (`write_to_file`, or `replace_in_file` for an existing file). Never write
  files with shell commands such as `echo`, `Out-File`, `Set-Content` or `>`.
- Never stop or kill processes (`Stop-Process`, `taskkill`, `kill`). If a file seems locked, write it again with the tool.
- Write the files first, then run `npm run check` once and fix what it reports.
- No new packages.

## What to change
1. In `src/app/layout.tsx` change only the title line to:
   `title: { default: "Trade-In Truth", template: "%s · Trade-In Truth" },`
2. Create these ten files. Each has exactly this shape, with its own title:

```tsx
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Findings" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
```

| File | Title |
| --- | --- |
| `src/app/appraisal/new/layout.tsx` | New appraisal |
| `src/app/appraisal/[id]/connect/layout.tsx` | Connect the car |
| `src/app/appraisal/[id]/scan/layout.tsx` | Scanning |
| `src/app/appraisal/[id]/findings/layout.tsx` | Findings |
| `src/app/appraisal/[id]/diagnosis/layout.tsx` | Likely repairs |
| `src/app/appraisal/[id]/estimate/layout.tsx` | Repair estimate |
| `src/app/appraisal/[id]/order/layout.tsx` | Parts order |
| `src/app/appraisal/[id]/drive/layout.tsx` | Test drive |
| `src/app/settings/layout.tsx` | This device |
| `src/app/verify/layout.tsx` | Check a report |

Don't add `metadata` to any `page.tsx`: most are client components, which can't export it.

## Fixed file `tests/unit/ui/tabTitles.test.ts`
```ts
// Each screen names itself in the browser tab (issue #102).
import { describe, expect, it } from "vitest";
import { metadata as newAppraisal } from "@/app/appraisal/new/layout";
import { metadata as connect } from "@/app/appraisal/[id]/connect/layout";
import { metadata as scan } from "@/app/appraisal/[id]/scan/layout";
import { metadata as findings } from "@/app/appraisal/[id]/findings/layout";
import { metadata as diagnosis } from "@/app/appraisal/[id]/diagnosis/layout";
import { metadata as estimate } from "@/app/appraisal/[id]/estimate/layout";
import { metadata as order } from "@/app/appraisal/[id]/order/layout";
import { metadata as drive } from "@/app/appraisal/[id]/drive/layout";
import { metadata as settings } from "@/app/settings/layout";
import { metadata as verify } from "@/app/verify/layout";

describe("screen titles", () => {
  it.each([
    [newAppraisal, "New appraisal"],
    [connect, "Connect the car"],
    [scan, "Scanning"],
    [findings, "Findings"],
    [diagnosis, "Likely repairs"],
    [estimate, "Repair estimate"],
    [order, "Parts order"],
    [drive, "Test drive"],
    [settings, "This device"],
    [verify, "Check a report"],
  ])("names screen %#", (metadata, title) => {
    expect(metadata.title).toBe(title);
  });
});
```

## Done when
- `npm run check` and `npm run build` pass, including the fixed test (already written for you; don't edit it).
- You change `src/app/layout.tsx` and create only the ten `layout.tsx` files above.
