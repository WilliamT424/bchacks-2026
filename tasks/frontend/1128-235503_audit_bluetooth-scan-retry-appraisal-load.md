# Let the Bluetooth scan page retry a failed appraisal load

Severity: Medium-low. Section: PLAN.md §16.

## What's wrong
`scan/BluetoothScan.tsx:151-155, 254, 258`: if `GET /appraisals/:id` fails, `odometerKm` stays null, so `onRetry` is
undefined, and because `error` is set the CHOOSE ADAPTER panel is hidden. On flaky wifi only "USE A DEMO CAR" is
offered; a full reload is the only way out.

## What to change
- Move the fetch into a `loadAppraisal` callback and pass it as `onRetry` while `odometerKm === null`.

Found by a code audit of origin/main (e8ea1ae) on 2026-11-28. Line numbers are from that commit.
