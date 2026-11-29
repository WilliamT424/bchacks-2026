# Confirm before turning off the customer link
Size: S

GitHub issue #104.

## Why
"Turn off link" revokes the customer's link at once, and it can't be undone. A mis-tap kills a link the customer may
already have, and afterwards nothing says the old link stopped working.

## Read first
- `src/components/ShareReport.tsx`: `revoke`, `run`, `create` and the "Turn off link" button.
- `src/components/UnsavedScanOffer.tsx` (around line 56): the app already uses `window.confirm` for a destructive action.
- `src/components/ui.tsx`: `Notice`.
- `tests/unit/ui/unsavedScan.test.tsx`: how UI tests fake `fetch`.

## How to work
- Write files with your file-writing tool (`write_to_file`, or `replace_in_file` for an existing file). Never write
  files with shell commands such as `echo`, `Out-File`, `Set-Content` or `>`.
- Never stop or kill processes (`Stop-Process`, `taskkill`, `kill`). If a file seems locked, write it again with the tool.
- Write the files first, then run `npm run check` once and fix what it reports.
- No new packages.

## What to change
In `src/components/ShareReport.tsx`:
1. Add `const [turnedOff, setTurnedOff] = useState(false);`
2. At the start of `revoke`, ask and stop if the user cancels:
   `if (!window.confirm("Turn off this link? Anyone who has it, including the customer, won't be able to open the report.")) return;`
   After the DELETE succeeds, call `setTurnedOff(true)` as well as `setShare(null)`.
3. In `create`, call `setTurnedOff(false)`.
4. In the `!share` branch, above the checkbox and the button, render:
   `{turnedOff && <div className="mb-3"><Notice tone="info" role="status">Link turned off. The old link and QR code no longer open the report.</Notice></div>}`
   Import `Notice` from `./ui` if it isn't imported yet.

## Tests
Add `tests/unit/ui/shareReportRevoke.test.tsx`:
- Fake `globalThis.fetch`: POST to `/api/appraisals/a/share` returns
  `Response.json({ url: "https://x.test/r/t1", token: "t1", expiresAt: "2026-12-29T00:00:00.000Z" })`;
  DELETE to `/api/share/t1` returns `new Response(null, { status: 204 })`. Record each call's method and URL.
- Render `<ShareReport appraisalId="a" />`, click "Share with customer", then wait for the "Turn off link" button.
- With `vi.spyOn(window, "confirm").mockReturnValue(false)`: click "Turn off link". No DELETE was sent and
  `https://x.test/r/t1` is still on screen.
- With `mockReturnValue(true)`: click it. One DELETE was sent, the text "Link turned off." appears, and the
  "Share with customer" button is back.
- In `afterEach`: `cleanup()`, restore the real `fetch`, `vi.restoreAllMocks()`.

## Done when
- `npm run check` passes.
- You change only `src/components/ShareReport.tsx` and add only the test file above.
