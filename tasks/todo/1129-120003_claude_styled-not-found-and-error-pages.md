# Styled not-found and error pages with a way home
Size: S

GitHub issue #103.

## Why
A bad URL shows Next.js's unstyled 404, and a crash shows the default error screen. Neither offers a way home.

## Read first
- `src/app/r/[token]/error.tsx`: the pattern to copy (`PageShell`, `primaryButton`).
- `src/components/ui.tsx`: `PageShell` (props `title`, `subtitle`, `back`), `primaryButton`, `secondaryButton`.

## How to work
- Write files with your file-writing tool (`write_to_file`, or `replace_in_file` for an existing file). Never write
  files with shell commands such as `echo`, `Out-File`, `Set-Content` or `>`.
- Never stop or kill processes (`Stop-Process`, `taskkill`, `kill`). If a file seems locked, write it again with the tool.
- Write the files first, then run `npm run check` once and fix what it reports.
- No new packages.

## What to change
1. Create `src/app/not-found.tsx`, a server component (no `"use client"`):
   - `export default function NotFound()`
   - `<PageShell title="Page not found" subtitle="The link may be old or mistyped." back={{ href: "/", label: "Home" }}>`
   - Inside it: `<Link href="/" className={`${primaryButton} w-full`}>Go to home</Link>` (`Link` from `next/link`).
2. Create `src/app/error.tsx` with `"use client"` on the first line:
   - `export default function AppError({ reset }: { reset: () => void })`
   - `<PageShell title="Something went wrong" subtitle="This screen hit a problem. Your saved appraisals are safe." back={{ href: "/", label: "Home" }}>`
   - Inside it: `<p role="alert" className="text-[15px] text-muted">Try again, or go back to the home screen.</p>`,
     then `<div className="grid gap-3 sm:grid-cols-2">` holding
     `<button type="button" onClick={reset} className={primaryButton}>Try again</button>` and
     `<Link href="/" className={secondaryButton}>Go to home</Link>`.
3. Add `tests/unit/ui/notFound.test.tsx` using `@testing-library/react`:
   - Render `NotFound` from `@/app/not-found`: the heading "Page not found" is shown and the link named "Go to home"
     has `href` "/".
   - Render `AppError` from `@/app/error` with `reset={vi.fn()}`: clicking "Try again" calls `reset` once.
   - Call `cleanup()` in `afterEach`.

## Done when
- `npm run check` and `npm run build` pass.
- The only files you add are the three above. Don't change `src/app/r/[token]/error.tsx`.
