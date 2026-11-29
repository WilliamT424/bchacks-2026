# Orchestrator plan

Kept by the Claude Code orchestrator. It reads this at the start of every loop run and updates it at the end.
Humans: this is the quickest way to see what is happening and what comes next.

## Direction (team update, 28 Nov)
"RepairSolutions2 helps you fix your own car. Trade-in Truth helps two strangers trust the same car."
1. Build first: a signed scan report that can't be faked (backend done; UI is the frontend team's).
2. If time: test-drive recorder (the old phone rides along, turns a drive into plain findings).
3. Stretch: before/after repair proof (compare two scans of one car).
4. Bonus: Canada-first (CAD, km, French customer report, Transport Canada recalls).
The cleared-codes reveal still opens the demo. AI diagnosis and parts are support, not the lead.

## Who owns what
| Area | Owner | Where |
|---|---|---|
| UI pages, components, Playwright | Frontend team | `claude/hackathon-frontend-setup-4tr7zv`, backlog `tasks/frontend/` |
| Server, AI, parts, report, rules, errors, demo routes | Backend Claude session | same branch; `backend/handoff` in progress |
| Car side: OBD layer, mock car, scan orchestrator | Orchestrator + workers | `overnight`, `src/lib/{obd,sim,scan}` |
| Test-drive analysis, scan comparison (pure logic) | Orchestrator + workers | `overnight`, `src/lib/{drive,compare}` |

The orchestrator merges the frontend branch into `overnight` whenever it moves. It never pushes to that branch or to `main`.

## Two orchestrator sessions
Two Claude Code sessions orchestrate (`bchacks-2026-c6` and a second one). Before building an item yourself, mark it
`(building: <session>)` here and push, so the other session skips it. Before writing tasks, check `tasks/todo/` for
files the other session's tasks create. Small edits to `bots/bot.py` go through one session at a time: mention them in
the log.

## Orchestrator builds (critical path; the bots failed these on short specs)
- [x] `obd/isotp.ts`, `obd/parse.ts`: ISO-TP reassembly and response parsing, 11- and 29-bit headers, spaces on/off (§8.5, B.4)
- [x] `obd/pids.ts`: decoders and supported-PID discovery (§8.6)
- [x] `obd/dtc.ts`, `obd/monitors.ts`, `obd/vin.ts` (§8.7–8.9), `obd/adapterInfo.ts` (§8.4; taken back from task 030)
- [x] `obd/elm327.ts`: serial queue, prompt framing, normalisation, error mapping, timeouts and retries (§8.2, §8.10)
- [x] `sim/`: scenario format, `MockEcu` encoder, the seven §9.2 scenarios; `obd/transports/mock.ts`
- [x] `scan/orchestrator.ts`: steps, events, ScanResult, partial results, resume after a drop (§10)
- [x] Golden-transcript replay: Appendix B.1 through session + orchestrator gives the B.1 decode
- [x] Every scenario round-trips; `no-connect`, `drop-mid-scan` + resume tested
- [x] `drive/types.ts` (idea 2)
- [x] `drive/recorder.ts`: poll PIDs and codes during a drive over the same connection as the scan
- [ ] `drive/analyze.ts`: run the rules (after the workers land them), sort findings (building: c6)
- [x] `sim/drives.ts`: two scripted demo drives (hero: P0420 returns at 9 min; civic: stuck-open thermostat + P0128), offline or live via `attachDemoDrive` + `demoClock`
- [ ] Scan comparison (idea 3): `compare/compareScans.ts`
- [x] Red-flag seam: wired by the backend; `tests/integration/live-scan-path.test.ts` checks the live mock path gives the backend's expected flags

## Worker queue
| Task | Size | Status |
|---|---|---|
| 2000-010 Web Bluetooth transport | L | queued |
| 2000-020 Parse extra BLE service UUIDs | S | failed untried (laptop-b login); requeue after fix |
| 2000-030 Parse adapter version, protocol, voltage | S | withdrawn: the orchestrator needed it now |
| 2000-040 Test-drive PID decoders (06 07 0B 0E 10 11) | S | queued |
| 2000-050 Drive rule: never warmed up | S | queued |
| 2000-060 Drive rule: ran hot | S | queued |
| 2000-070 Drive rule: charging voltage | S | queued |
| 2000-080 Drive rule: fuel trim at highway speed | S | queued |
| 2000-090 Drive rule: codes came back | S | queued |
| 2000-100 Drive rule: unsteady idle | S | queued |
| 2100-010 Decode PIDs 06 07 10 11 (replaces 040) | S | queued (audit) |
| 2100-020 ISO-TP: keep good modules | S | queued (audit) |
| 2100-030 Map ERRnn to BusError | S | queued (audit) |
| 2100-040 ELM327 late write failure | S | queued (audit) |
| 2100-050 Scan steps survive one bad read | M | queued (audit) |

## Keep the queue full
Every loop run, leave at least 8 tasks in `tasks/todo/`, at least 6 of them Size S, so no worker waits.
Review failures first and requeue what is still needed, then write new tasks. Each must meet the rules below
and serve the demo or the team's direction: don't pad the queue with noise.

## How tasks are written
- One task touches one or two new files. It names the files to read, the exact signatures, and the expected values.
- For S tasks the orchestrator writes the test itself as a `## Fixed file`, so passing the gate proves correctness.
- Parallel tasks never touch the same files.
- Every merge is reviewed. Bad merges are reverted with a note in the task file.

## Log
- 2026-11-28 17:50 MST: merged the backend branch into `overnight`, retired the planners, cleaned the queue,
  added claiming, waiting, sizes and fixed files to `bot.py`, queued the first three tasks.
- 2026-11-28 18:20 MST: the OBD core, mock car and scan orchestrator are on `overnight` (405 tests). The old planners
  were still running and kept queueing UI tasks; swept to `tasks/frontend/` each time. Queued the PID decoders and
  six test-drive rules as S tasks with fixed tests.
- 2026-11-28 18:35 MST: merged the finished backend (rules engine, error catalog, demo scans). Scan errors now use catalog
  codes. Live mock scans give exactly the backend's expected red flags. Added the drive recorder. Workers: no claims yet
  (still waiting for the restart).
- 2026-11-28 18:45 MST: workers restarted. laptop-b's Cline is logged in to a Cline account, not LM Studio
  ("Unauthorized"), so 2000-020 failed untried and 2000-040 was orphaned (requeued). bot.py now returns such tasks
  and stops the worker, and checks Cline at startup. Withdrew a planner UI task the desktop had claimed and deleted a
  planner task that would have overwritten pids.ts. laptop-a is working (claimed 2000-060).
- 2026-11-28 18:48 MST (a second Claude session, at the user's request): added 2000-110 to 2000-140,
  requeued 020, 040 and 070, added the queue rule. Runs for 040, 060 and 070 ended with Cline's
  `[abort] aborted by another client`; check the worker machines. 060 is left in `tasks/failed/` for review.
- 2026-11-28 18:55 MST (second session): `aborted by another client` is Cline's loop detector (cline/cline issue
  15138), not the machines. `bot.py` now warns the coder, retries once and labels the failure. Workers must
  restart to get it; then requeue 060 and 090.
- 2026-11-28 19:05 MST (c6): reviewed merges 050 warmup, 080 fuel trim, 020 BLE UUIDs: clean, fixed tests intact.
  060 and 090 failed in Cline's loop detector while the model searched directories. Requeued them (and reworked 100)
  with the types inline, a skeleton and "don't search directories". Building sim/drives.ts, then drive/analyze.ts.
- 2026-11-28 19:15 MST (c6): added the scripted demo drives; a live recording of the civic drive through the mock car
  and the real recorder triggers the worker-built warmup rule. Next: drive/analyze.ts once 060/070/090/100 land.
- 2026-11-28 19:25 MST (c6): 070 failed because laptop-b's model wrote the file line by line with PowerShell
  `Out-File`, hit a lock and ran `Stop-Process -Name node -Force`. Every S task in todo now has a "How to work" block
  (file tools only, never kill processes), and bot.py's coder prompt says the same (bot.py change by c6). Requeued
  070 (inline types) and the orphaned 040 claim.
- 2026-11-28 23:55 MST (audit session, at the user's request): audited origin/main. `main` already has the web
  Bluetooth transport and the overheat, charging and codes rules, so 060 and 090 moved to `tasks/backlog/`
  (070 was already claimed). **Merge `main` into `overnight` before writing more drive tasks**: see
  `tasks/backlog/2100-900_audit_after-main-sync.md` for the expected conflicts and three fixes waiting on it.
  Queued 2100-010..050; each fixed test was checked to fail before and pass after a reference fix on `main`
  (full suite green). 040 failed only because `recorder.test.ts` wrongly said the hero car lacks PID 10.
  UI findings went to `tasks/frontend/1128-2355*`, server findings to the new `tasks/server/` folder.
