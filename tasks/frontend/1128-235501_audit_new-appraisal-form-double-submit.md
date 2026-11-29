# Stop the new-appraisal form creating duplicates

Severity: Medium. Section: PLAN.md §16.

## What's wrong
`src/app/appraisal/new/NewAppraisalForm.tsx:64-69`: after a successful POST the code calls `router.push()` and then
`finally { setLoading(false) }` turns the submit button back on while the next page is still loading. On a slow phone a
second tap on CREATE APPRAISAL creates a second appraisal, which then shows on the home list.

## What to change
- Call `setLoading(false)` only on the error paths, as `startDemo` on the home page already does.
- A Vitest UI test: after a successful submit the button stays disabled and `fetch` is called once, even if clicked again.

Found by a code audit of origin/main (e8ea1ae) on 2026-11-28. Line numbers are from that commit.
