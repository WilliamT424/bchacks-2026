# Rules for coding agents

## Reading the plan
PLAN.md is the source of truth for what to build and how it behaves. It is too large to read whole.
List its headings (`grep -n "^##" PLAN.md`), then read only the line ranges for the sections your task names.

PLAN.md was written for a different loop setup. Where it mentions these, use this instead:

| PLAN.md says | Here |
|---|---|
| `TASKS.md` (build order) | `tasks/todo/`, taken in filename order |
| `PROMPT.md`, `run_loop.sh` | `bots/bot.py` |
| `PROGRESS.md`, `BLOCKED.md` | `tasks/done/`, `tasks/failed/` (written by the script) |
| "commit with the task ID" | The script commits. Do not run git. |

## Rules that must never be broken (PLAN.md §5)
- OBD is read-only. Only allowlisted commands are sent. Mode `04` (clear codes) must be impossible, with a test.
- Never invent part numbers, prices or URLs. Mock data must be visibly marked as fixture data.
- A code is a symptom, not a diagnosis. Wording about cleared codes never accuses anyone.
- Never send customer names to AI providers.
- Tests never touch the network. Never delete or weaken a test to make it pass.
- No secrets in git. Document variables in `.env.example`.
- Severity is never shown by color alone.

## Code boundaries (PLAN.md §7.3)
- `src/lib/{obd,sim,scan,rules,estimate,order,units,money}`: pure TypeScript. No React, no Node-only APIs,
  no DOM (except the Web Bluetooth transport).
- `src/lib/{ai,enrich,db}` and `src/lib/parts/providers`: start with `import 'server-only'`.
- Humans own the UI and the server. Overnight agents work only in `src/lib/{obd,sim,scan,rules}` and their tests.
  The red-flag rules in `src/lib/rules` are built and wired into the server; extend them, don't rewrite them.

## Working
- Do one task. Make the smallest change that meets "Done when". Don't change the product scope.
- Add tests for new logic. Run `npm run check` and fix failures before finishing.
- Keep the demo flow working. Unfinished features must not break it.
- If the plan is ambiguous or impossible, pick the simplest option and add a line to `DECISIONS.md`.
- Don't wait for a human.
