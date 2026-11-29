# Car-side fixes that need `main` merged into `overnight` first

For the orchestrator. Found by a code audit of origin/main (e8ea1ae) on 2026-11-28. These touch files that exist on
`main` but not yet on `overnight` (`src/lib/drive/rules/codes.ts`, `src/lib/obd/transports/webbluetooth.ts`), so
they can't be queued until the branches are synced. Write them as S tasks with fixed tests after the merge.

## `main` already has what 2000-010, 060, 070 and 090 build
`main` has `src/lib/obd/transports/webbluetooth.ts`, `src/lib/drive/rules/{overheat,charging,codes}.ts`,
`src/lib/drive/findings.ts` (all rules combined) and `src/lib/scan/live.ts`. On `main` the drive rules take an
optional `units` argument (`DriveRule = (recording, units?) => …`), and `idle.ts` and `summary.ts` differ from the
workers' versions here, so the sync merge will conflict in `src/lib/drive/{types,summary}.ts` and `rules/idle.ts`.
060 (overheat) and 090 (codes) were withdrawn from `todo/` into this folder for that reason. 070 (charging) was
already claimed; expect an add/add conflict on `rules/charging.ts`. Take `main`'s side for every one of them.

## 1. A failed code read during a drive gives a false "code came back" (medium)
- `src/lib/drive/recorder.ts:130`: `readCodes` turns a failed read into `[]`, the same as "no codes".
- `src/lib/drive/rules/codes.ts:6` uses the first check as the baseline. If the first `07` read times out while P0420
  is already pending, the rule reports DRIVE-CODES (high), "P0420 came back during the drive". Expected: no finding.
- Fix: add `failed?: true` to `DriveDtcCheck` (`src/lib/drive/types.ts`) when either read fails. `checkCodesDuringDrive`
  uses the first check that didn't fail as the baseline, and skips failed checks after it.
- Fixed test: first check failed and P0420 pending in every later check → `null`; a code moving from pending to
  stored → `null`.

## 2. Bluetooth discovery gives up after the first service it finds (low)
- `src/lib/obd/transports/webbluetooth.ts:140`: `break` stops at the first service that exists, even if it has no
  notify or write characteristic. An adapter with an unrelated FFF0 service and the real one on FFE0 gets
  `AdapterNotFoundError`. Fix: `continue` to the next service; only fail after trying them all.

## 3. A late answer after a timeout is credited to the next command (medium, orchestrator-sized)
- `src/lib/obd/elm327.ts:171,196-205`: `exchange` clears the buffer and sends the next command at once. If the
  timed-out command's answer arrives afterwards, it resolves the new command, and the shift can carry on. The parser's
  mode and PID check stops wrong values being stored, so data is lost rather than corrupted. A real ELM327 usually
  prints `STOPPED`; clones and the WebSocket bridge may not.
- Fix idea: after a timeout, wait briefly for the stale prompt and discard it; or when the answer's echo or PID doesn't
  match the command, discard it and keep waiting. Not a small-model task.

## Smaller notes
- `errorForLine` (`src/lib/obd/parse.ts`) doesn't map `LV RESET` or `ACT ALERT`. After either, the adapter has reset
  its settings (headers off), so retrying in the same session gives the wrong format. Decide the right error first.
- `ScanResultSchema` (`src/lib/scan/types.ts:69-107`) has no `.max()` on `dtcs`, `rawLog`, `ecus`, `supportedPids`,
  and public server routes parse it (see `tasks/server/1128-235502_audit_limit-request-body-size.md`).
- The hero scenario title "Looks perfect… or is it?" (`src/lib/sim/scenarios.ts:27`) is shown on the connect page;
  see `tasks/frontend/1128-235507_audit_neutral-cleared-codes-copy.md`.
