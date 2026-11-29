# Don't leave an appraisal stuck on SCANNING

Severity: Medium. Section: PLAN.md §10, §16.

## What's wrong
`scan/DemoScan.tsx:55` sets the status to `scanning`, and the CANCEL link (line 92) or any navigation away never resets it.
`scan/BluetoothScan.tsx:146-148,204` disconnects on unmount, but `showFailure` returns early when unmounted, so
`scan_failed` is never sent. Start a demo scan, tap CANCEL, go home: the record shows SCANNING for good.

## What to change
- On cancel and on unmount mid-scan, send a best-effort `scan-status` update (for example `scan_failed` with a
  "cancelled" error), or have the server treat a `scanning` status older than a few minutes as stale.
- A test that cancelling a demo scan leaves the appraisal out of `scanning`.

Found by a code audit of origin/main (e8ea1ae) on 2026-11-28. Line numbers are from that commit.
