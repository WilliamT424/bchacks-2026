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

## Orchestrator builds (critical path; the bots failed these on short specs)
- [ ] `obd/parse.ts`: ISO-TP reassembly and response parsing, 11- and 29-bit headers, spaces on/off (§8.5, B.4)
- [ ] `obd/pids.ts`: decoders and supported-PID discovery (§8.6)
- [ ] `obd/dtc.ts`, `obd/monitors.ts`, `obd/vin.ts` (§8.7–8.9)
- [ ] `obd/elm327.ts`: serial queue, prompt framing, normalization, error mapping, timeouts and retries (§8.2, §8.10)
- [ ] `sim/`: scenario format, `MockEcu` encoder, mock transport, hero `cleared-jetta` (§9)
- [ ] `scan/orchestrator.ts`: steps, progress events, ScanResult, partial results (§10)
- [ ] Golden-transcript replay test: Appendix B.1 through session + orchestrator gives the B.1 decode
- [ ] Remaining scenarios and round-trip tests, `no-connect`, `drop-mid-scan` with resume
- [ ] Test-drive recorder analysis (Idea 2) and scan comparison (Idea 3)

## Worker queue
| Task | Size | Status |
|---|---|---|
| 2000-010 Web Bluetooth transport | L | queued |
| 2000-020 Parse extra BLE service UUIDs | S | queued |
| 2000-030 Parse adapter version, protocol, voltage | S | queued |

## How tasks are written
- One task touches one or two new files. It names the files to read, the exact signatures, and the expected values.
- For S tasks the orchestrator writes the test itself as a `## Fixed file`, so passing the gate proves correctness.
- Parallel tasks never touch the same files.
- Every merge is reviewed. Bad merges are reverted with a note in the task file.

## Log
- 2026-11-28 17:50 MST: merged the backend branch into `overnight`, retired the planners, cleaned the queue,
  added claiming, waiting, sizes and fixed files to `bot.py`, queued the first three tasks.
