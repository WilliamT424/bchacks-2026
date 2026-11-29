# Link the Settings screen from the home page
Size: S

GitHub issue #101.

## Why
`/settings` ("This device") has no link anywhere in the app, so nobody can find it.

## Read first
- `src/app/page.tsx`: the `<nav aria-label="Main">` in the header holds one link, "Check a report".
- `src/components/ui.tsx`: `ghostButton`.

## How to work
- Write files with your file-writing tool (`write_to_file`, or `replace_in_file` for an existing file). Never write
  files with shell commands such as `echo`, `Out-File`, `Set-Content` or `>`.
- Never stop or kill processes (`Stop-Process`, `taskkill`, `kill`). If a file seems locked, write it again with the tool.
- Write the file first, then run `npm run check` once and fix what it reports.
- No new packages. Reuse the class strings and components from `src/components/ui.tsx`.

## What to change
In `src/app/page.tsx`, inside the existing `<nav aria-label="Main">`, after the "Check a report" link, add:

```tsx
<Link href="/settings" aria-label="This device" className={ghostButton}>
  <Smartphone size={20} aria-hidden />
</Link>
```

Add `Smartphone` to the existing `lucide-react` import. Change nothing else.

## Done when
- `npm run check` passes.
- The home page header has a link to `/settings` whose accessible name is "This device".
- The only file you change is `src/app/page.tsx`.
