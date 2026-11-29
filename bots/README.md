# Overnight agents

A Claude Code orchestrator writes the tasks. Three local workers (one desktop, two laptops) claim and code them.
They coordinate only through git, on the `overnight` branch.

```
                    ┌─> desktop  (27B + Cline, any size) ─┐
orchestrator ─> tasks/todo/ ─> laptop A (9B + Cline, Size: S) ─┼─> task/<name> branch ─ check.py ─┬ pass: merge, tasks/done/
(Claude Code)       └─> laptop B (9B + Cline, Size: S) ─┘                                  └ fail: tasks/failed/
      ▲                                                                                                 │
      └──────────── reviews every merge and failure, then writes the next tasks ─────────────────────────┘
```

- `main` is yours. Bots and the orchestrator only push `overnight` and `task/*`. Merge `overnight` into `main` when you're happy.
  Workers started with `--base main` open pull requests into `main` instead (see "Working on main" below).
- A worker **claims** a task by moving it from `tasks/todo/` to `tasks/doing/` and pushing. The first push wins, so
  several workers never take the same task.
- When the queue is empty, workers **wait** and check again every minute (`--poll`). They don't invent tasks
  unless you pass `--self-plan`.
- Each task has a `Size:` line (S, M or L). Laptops run with `--max-size S`, so they only take small tasks
  (tests, fixtures, one small function). Tasks without a size count as M.
- A coder's follow-up ideas go to `tasks/proposed/`. The orchestrator reviews them; they never enter the queue directly.
- `tasks/backlog/` holds work the orchestrator has not handed out yet. The current plan is in `bots/orchestrator.md`.
- If a worker dies mid-task, its task stays in `tasks/doing/`. The orchestrator moves stale ones back to `todo/`.

## Working on main (pull requests)

`--base main` makes a worker take tasks from `tasks/todo/` on `main` instead, for work that has to start from the
current `main` (for example UI tasks for GitHub issues). `main` stays the humans' branch: the bot never pushes it.

```powershell
git checkout main; git pull        # this bot.py version is on main; an older copy doesn't know --base
python bots/bot.py work --base main --name laptop-a --max-size S --hours 8
```

- A worker **claims** a task by pushing a new `task/<task file name>` branch holding a claim commit. The first push
  wins. A task with a `task/...` branch is taken, so workers skip it.
- When the coder finishes, the worker runs `bots/check.py` and opens a **pull request into `main`** with the GitHub
  CLI. The pull request moves the task file to `tasks/done/`, so merging it also updates the queue.
- The task's "GitHub issue #N" lines become `Closes #N` in the pull request. If the check fails, the pull request
  is a draft that only says "Related to #N", with the task moved to `tasks/failed/` and the check output.
- To retry a task, close its pull request and delete its `task/...` branch. A worker that dies mid-task also leaves
  its branch behind, so delete that branch to free the task.
- Needs `gh` installed and logged in (`gh auth login`) on that machine.
- Pull requests aren't merged by the bots. Review each one, then merge it on GitHub.

The task writers fill `main`'s queue the same way: `local_orchestrator.py --base main` and `bot.py plan --base main`
(or `work --base main --self-plan`).

```powershell
python bots/local_orchestrator.py --repo C:\Users\Anthony\orch-clone --base main --hours 30
```

- Each new task, and each proposal the orchestrator accepts, first gets a **GitHub issue** labelled `bot-task`.
  The task file then says "GitHub issue #N", so the worker's pull request closes that issue.
- The writers push the task file **straight to `main`**. That push is refused unless every changed file is under
  `tasks/`, so code still only reaches `main` through a reviewed pull request. If the push fails, the new issue is
  closed again.
- The orchestrator counts a task as taken while it has a `task/...` branch. A claim branch with no pull request and
  no commit for `--stale-minutes` (default 120) is deleted, which frees the task.
- With `--min-todo 3` the orchestrator keeps three unclaimed tasks on `main`. Every task it writes is also an
  issue, so lower it or stop the orchestrator if the issue list fills up.

## Switching from the old planners

The old `bot.py` is already loaded in each running process, so every machine must restart to pick this version up.
On each machine, press Ctrl+C to stop the bot, then:

```powershell
git fetch origin
git reset --hard origin/overnight   # the bot clone only; it deletes local changes
```

Then start the right command below. Laptops no longer run `bot.py plan`.

## Every machine

The commands below are for Windows PowerShell. Needs git, Python 3.9+, Node.js (an LTS version), LM Studio,
and internet for `npm install`. Git must be able to push without asking for a password.

```powershell
git clone -b overnight https://github.com/WilliamT424/bchacks-2026.git bot-clone
cd bot-clone
ni .botclone         # Command Prompt: type nul > .botclone
git push --dry-run   # checks that this machine can push; changes nothing
```

Already cloned? Skip the `git clone` line, and inside that folder run these before `ni .botclone`:

```powershell
git fetch origin
git switch overnight
git pull
```

Use this clone only for the bot. It deletes uncommitted changes.

Load the model and start the server (check flags with `lms load --help`):

```powershell
lms ls
lms load <model-key> --context-length 32768
lms server start
```

If the model doesn't fit in memory at 32768, try a smaller quantization before a smaller context.

Install the Cline CLI and point it at LM Studio once:

```powershell
npm install -g cline
cline auth           # choose LM Studio, base URL http://localhost:1234, pick the loaded model
cline "say hello"    # confirm it answers
```

If PowerShell says running scripts is disabled, run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once.
The CLI has its own settings, separate from the Cline editor extension.

## Desktop (worker, any size)

```powershell
python bots/bot.py work --name desktop --hours 30
```

## Laptops (workers, small tasks only)

```powershell
python bots/bot.py work --name laptop-a --max-size S --hours 30
python bots/bot.py work --name laptop-b --max-size S --hours 30
```

On startup each worker runs the full check (`npm install`, `npm run check`, `npm run build`) on a clean `overnight`,
which takes a few minutes, then asks Cline for one word to make sure it can reach its model. After that it logs
`waiting for the orchestrator` whenever the queue is empty.

If Cline reports a setup problem (not logged in, LM Studio not running, no model), the worker puts the task back in
`tasks/todo/` instead of failing it and stops with instructions. The usual cause: `cline auth` is set to a Cline
account instead of LM Studio. Run `cline auth`, choose LM Studio (base URL `http://localhost:1234`), check that
`cline "say hello"` answers, and restart the worker.

If the output ends with `[abort] aborted by another client`, nothing else interrupted the run. Cline's loop detector
stopped a model that kept making the same call. The worker retries that task once in a fresh session. If it gets stuck
again, the task fails with a note saying so.

## Safety

The worker lets Cline run **any shell command without asking**. The script's limits on which files get
committed do not limit what a command can do on the machine.

- Best: run it in a VM, container, or a separate user account with nothing personal in it.
- Give that account a GitHub token limited to this repository.
- Keep API keys and `.env` files with real secrets off that machine.

## Keep the machines awake

Keep them plugged in. In Settings > System > Power, set Sleep to Never, or run:

```powershell
powercfg /change standby-timeout-ac 0
powercfg /change hibernate-timeout-ac 0
```

On laptops, leave the lid open. To keep a log, add `| Tee-Object bot.log` to the command.

## Checking on it

```powershell
git fetch
git log --first-parent origin/main..origin/overnight --oneline
git ls-tree --name-only origin/overnight tasks/doing/    # who is working on what
```

Run the app from `overnight`. If it's good, merge it into `main`. If one task is bad, revert its merge
commit with `git revert -m 1 <commit>`. Failed tasks, with the check output and the end of the Cline output,
are in `tasks/failed/`.

## Task format

The orchestrator writes tasks, but you can add one by hand: put a file named `0000-000000_you_short-title.md`
in `tasks/todo/`. Files are taken in name order, so that name jumps the queue.

```markdown
# Short title
Size: S

## Why
## Read first
## What to change
## Done when
```

Small local models do best with tasks that name the exact files to read and create, the function signatures,
and the test cases with their expected values.

A task can also carry files the coder may not change, usually the orchestrator's tests. The worker writes each one
before Cline starts (so the agent can run it) and again afterwards (so any edit is undone). Only paths under
`tests/` are allowed:

````markdown
## Fixed file `tests/unit/obd/example.test.ts`
```ts
// test code
```
````

## Settings

`python bots/bot.py --help` lists them: run length (`--hours`, default 8), largest task size (`--max-size`,
default L), seconds between queue checks while idle (`--poll`, default 60), plan when idle (`--self-plan`),
time per task (`--minutes`, default 30), and LM Studio address (`--url`). The planner settings (`--focus`,
`--max-todo`, `--wait`, `--max-tokens`) apply to `bot.py plan` and `--self-plan`.
The worker stops after 5 failures in a row.

## Watching the model

`python bots/watch.py` follows what the model is doing inside Cline: its thinking (dim), replies (green), tool
calls (cyan) and tool output (yellow). It reads Cline's session files in `~/.cline/data/sessions` and changes
nothing. Run it from your main repo, not the bot clone (the bot deletes untracked files there).
`--all` starts from the beginning of the current task, `--list` lists recent sessions, and `<id>` prints one.

## Local orchestrator (optional)

`bots/local_orchestrator.py` does the routine orchestrator jobs with a local model, so workers don't sit idle:

1. Returns tasks that any worker claimed and abandoned to `tasks/todo/`: no activity for `--stale-minutes`
   (default 120), counting commits that touched the task on `overnight` and pushes to its `task/<name>_*` branch.
   No model needed.
2. When fewer than `--min-todo` (default 3) tasks are available, it takes a turn and refills the queue to 3.
   It first reviews proposals in `tasks/proposed/` (accept into `todo/` with a Size line, or move to
   `tasks/rejected/` with a reason). Then it writes new tasks, each from a different angle in turn:
   - **review**: reads one source file and finds a bug, a missed edge case or missing error handling
   - **untested**: picks a source file no test imports and asks for its unit tests
   - **improve**: reads one file and finds a general improvement (clarity, robustness, accessibility, copy)
   - **plan**: moves `bots/orchestrator.md`'s plan forward

   It skips files that queued or recent tasks already name, and makes at most `--max-per-round` (6) model calls
   per refill.

It only moves or adds files under `tasks/` and pushes to `overnight`. It shares the worker's model and takes turns
with it: before asking the model, it waits until no Cline run is in progress on that machine. Run it from your main
repo against its own clone:

```powershell
git clone -b overnight https://github.com/WilliamT424/bchacks-2026.git C:\Users\you\orch-clone
type nul > C:\Users\you\orch-clone\.botclone
python bots\local_orchestrator.py --repo C:\Users\you\orch-clone --dry-run --once   # preview one round
python bots\local_orchestrator.py --repo C:\Users\you\orch-clone
```

Tell the Claude Code orchestrators when one is running, since both write to the same queue.

## Ollama instead of LM Studio

`bot.py` and `local_orchestrator.py` take any OpenAI-compatible endpoint, so Ollama works with
`--url http://localhost:11434/v1`. In `cline auth`, choose Ollama with base URL `http://localhost:11434`.

- Make a named model with the context you want, and point Cline and both scripts at that name:
  `FROM qwen3.8:27b` and `PARAMETER num_ctx 196608`, then `ollama create qwen3.8-worker -f Modelfile`.
- Cline sends its own context size to Ollama (32768 unless told otherwise), which overrides the model file. Set it
  in `~/.cline/data/settings/providers.json`: add `"contextWindow": 196608` next to `"model"` under
  `providers.ollama.settings`, then restart the worker. (`models.json` has a `contextWindow` field too, but Cline
  ignores it for Ollama.)
  `local_orchestrator.py` asks for whatever size is already loaded, so taking turns never reloads the model.
- Set these user environment variables and restart Ollama: `OLLAMA_FLASH_ATTENTION=1` and `OLLAMA_KV_CACHE_TYPE=q8_0`
  (halves the context memory), and `OLLAMA_KEEP_ALIVE=30m` (keeps the model loaded through `npm run check`).
  With 8-bit context, the 27B (Q4_K_M) needs about 16.3 GB plus about 37 MB per 1k tokens of context: measured at 28.0 GB
  of 32.6 GB in use at 192k context with a desktop session open.
- Ollama overestimates memory for this model and evicts a second model rather than share the GPU, so run the
  orchestrator on the same model as the worker.
- After restarting Ollama, check that no `llama-server` process from before the restart still holds VRAM.
