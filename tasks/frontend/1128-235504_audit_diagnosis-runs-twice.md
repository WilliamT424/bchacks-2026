# Don't run the diagnosis twice when the page remounts

Severity: Low. Section: PLAN.md §13.

## What's wrong
`diagnosis/page.tsx:89-122`: the `running` guard is a ref, so it only lives for one mount, and the effect has no
cancellation. Leave the page while it shows "Ranking likely causes..." and come back: a second `POST /diagnose` starts
(a paid AI call when live) and resets `parts: null` while the first run's parts lookup may still be writing.

## What to change
- Add a cancelled flag in the effect cleanup, and skip the call when the appraisal status shows a diagnosis is running
  or done.
- See also `tasks/server/1128-235501_audit_drop-stale-ai-writes.md` (the server should drop a stale write).

Found by a code audit of origin/main (e8ea1ae) on 2026-11-28. Line numbers are from that commit.
