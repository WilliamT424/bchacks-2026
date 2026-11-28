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
- Run **one** worker. There is no locking, so a second worker would take the same task.

## Before the first night

1. Write `GOALS.md`. This steers everything the planners propose.
2. Get a small working app into the repo by hand.
3. Put real commands in `bots/check.py`.
4. Commit and push `main`, then create the bot branch:
   ```bash
   git switch -c overnight && git push -u origin overnight && git switch main
   ```
5. On GitHub, protect `main` so a bot cannot push to it.

## Every machine

Needs git, Python 3.9+, and LM Studio. Git must be able to push without asking for a password.

```bash
git clone -b overnight https://github.com/WilliamT424/bchacks-2026.git bot-clone
cd bot-clone
touch .botclone      # PowerShell: ni .botclone
```

Use this clone only for the bot. It deletes uncommitted changes.

Load the model and start the server (check flags with `lms load --help`):

```bash
lms ls
lms load <model-key> --context-length 32768
lms server start
```

If the model doesn't fit in memory at 32768, try a smaller quantization before a smaller context.

## Laptops (planners)

Give each a different focus so they don't propose the same things:

```bash
python3 bots/bot.py plan --name laptop-a --focus "features that make the demo better"
python3 bots/bot.py plan --name laptop-b --focus "bugs, tests, and UI polish"
```

## Desktop (worker)

Install the Cline CLI and point it at LM Studio once:

```bash
npm install -g cline
cline auth           # choose LM Studio, base URL http://localhost:1234, pick the 27B model
cline "say hello"    # confirm it answers
python3 bots/bot.py work
```

The CLI has its own settings, separate from the Cline editor extension.

## Safety

The worker lets Cline run **any shell command without asking**. The script's limits on which files get
committed do not limit what a command can do on the machine.

- Best: run it in a VM, container, or a separate user account with nothing personal in it.
- Give that account a GitHub token limited to this repository.
- Keep API keys and `.env` files with real secrets off that machine.

## Keep the machines awake

- macOS: `caffeinate -i python3 bots/bot.py work` (keep laptops plugged in with the lid open)
- Windows: set Sleep to Never in power settings
- Linux: `systemd-inhibit python3 bots/bot.py work`

Add `| tee bot.log` to keep a log.

## First run (while you're awake)

```bash
python3 bots/bot.py plan --hours 0.01     # one planner round
python3 bots/bot.py work --hours 0.01     # one task
```

## The next morning

```bash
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

`python3 bots/bot.py --help` lists them: run length (`--hours`, default 8), queue limit
(`--max-todo`, default 8), time per task (`--minutes`, default 30), and LM Studio address (`--url`).
The worker stops after 5 failures in a row.
