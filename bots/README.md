# Overnight agents

Two laptops plan, one desktop codes. They coordinate only through git.

```
laptop A (9B) ─┐                      ┌─> task/<name> branch ─ check.py ─┬ pass: merge into overnight
               ├─> tasks/todo/ ─> desktop (27B + Cline)                  └ fail: tasks/failed/
laptop B (9B) ─┘        ▲                                                        │
                        └──────── planners read done/ and failed/ ───────────────┘
```

- `main` is yours. Bots only push `overnight` and `task/*`.
- Planners only add files to `tasks/todo/`, each with a unique name, so they don't conflict.
- The desktop also creates tasks: the coder can leave one follow-up per task, and when the queue is empty
  the worker plans a task itself.
- Run **one** worker. There is no locking, so a second worker would take the same task.

## Before the first night

1. Check `GOALS.md` (steers the planners) and `tasks/todo/` (the build order from `PLAN.md`).
2. Commit and push `main`, then create or update the bot branch:
   ```powershell
   git push origin main
   git push origin main:overnight
   ```
3. On GitHub, protect `main` so a bot cannot push to it.

## Every machine

The commands below are for Windows PowerShell. Needs git, Python 3.9+, and LM Studio. The desktop also needs Node.js (an LTS version) and internet for `npm install`. Git must be able to push without asking for a password.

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

## Laptops (planners)

Give each a different focus so they don't propose the same things. The queue starts with the planned tasks,
so `--max-todo 50` leaves room for the planners to add their own after them:

```powershell
python bots/bot.py plan --name laptop-a --max-todo 50 --focus "missing tests and error states for work already built"
python bots/bot.py plan --name laptop-b --max-todo 50 --focus "UI polish and accessibility for screens already built"
```

## Desktop (worker)

Install the Cline CLI and point it at LM Studio once:

```powershell
npm install -g cline
cline auth           # choose LM Studio, base URL http://localhost:1234, pick the 27B model
cline "say hello"    # confirm it answers
python bots/bot.py work
```

If PowerShell says running scripts is disabled, run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once.
The CLI has its own settings, separate from the Cline editor extension.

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

## First run (while you're awake)

The first tasks build the foundation everything else depends on, so watch at least the first one or two
and read the code before leaving it.

```powershell
python bots/bot.py plan --hours 0.01 --wait 1 --max-todo 50   # one planner round
python bots/bot.py work --hours 0.01 --minutes 45      # one task (the scaffold is slow)
```

## The next morning

```powershell
git fetch
git log --first-parent origin/main..origin/overnight --oneline
git diff origin/main origin/overnight
```

Run the app from `overnight`. If it's good, merge it into `main`. If one task is bad, revert its merge
commit with `git revert -m 1 <commit>`. Read `tasks/failed/` to see what to rewrite or drop.

## Task format

You can add tasks by hand: put a file named `0000-000000_you_short-title.md` in `tasks/todo/`.
Files are taken in name order, so that name jumps the queue.

```markdown
# Short title

## Why
## What to change
## Done when
```

## Settings

`python bots/bot.py --help` lists them: run length (`--hours`, default 8), queue limit
(`--max-todo`, default 8), time per task (`--minutes`, default 30), planner reply cap (`--max-tokens`, default none), and LM Studio
address (`--url`).
The worker stops after 5 failures in a row.
