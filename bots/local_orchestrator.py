#!/usr/bin/env python3
"""A local-model orchestrator for the overnight workers (bots/README.md on the `overnight` branch).

It does the routine parts of the orchestrator's job, so the workers never sit idle or stuck:

  1. Stale claims: a task left in tasks/doing/ longer than --stale-minutes (its worker died or was
     stopped) goes back to tasks/todo/, without the claim note.
  2. When fewer than --min-todo (default 3) tasks are available, it takes a turn and refills the queue:
     a. Proposals: the model reviews the oldest file in tasks/proposed/ and either moves it into
        tasks/todo/ with a Size line, or moves it to tasks/rejected/ with a reason.
     b. New tasks: with nothing proposed, the model writes new tasks until the queue is full again.
        Each one comes from a different angle, in turn:
          review    - read one source file and find a bug, a missed edge case or missing error handling
          untested  - pick a source file no test imports and ask for its unit tests
          improve   - read one file and find a general improvement (clarity, robustness, accessibility, copy)
          plan      - move bots/orchestrator.md's plan forward

It only pushes to `overnight`, and only moves or adds files under tasks/. It never edits code.

With --base main it fills main's queue instead, for workers run with `bots/bot.py work --base main`:
  - Each new or accepted task also becomes a GitHub issue (label bot-task), and the task file names it
    ("GitHub issue #N"), so the worker's pull request closes it. Needs the gh CLI, logged in.
  - It pushes main only when every changed file is under tasks/.
  - A task is claimed while a task/<task file name> branch exists. A stale claim is such a branch with no pull
    request and no commit for --stale-minutes: it deletes the branch, which frees the task.

It shares the worker's model (one copy in VRAM) and takes turns with it: before asking the model anything, it
waits until no Cline run is in progress on this machine. Stale claims need no model, so they never wait.

Run it against its own clone (it resets that clone to origin/overnight every round):

  git clone -b overnight https://github.com/WilliamT424/bchacks-2026.git C:\\Users\\Anthony\\orch-clone
  type nul > C:\\Users\\Anthony\\orch-clone\\.botclone
  python bots/local_orchestrator.py --repo C:\\Users\\Anthony\\orch-clone
  python bots/local_orchestrator.py --repo ... --dry-run   # say what it would do, change nothing
"""
import argparse
import json
import os
import random
import re
import subprocess
import sys
import time
import urllib.request
from datetime import datetime
from pathlib import Path

BRANCH = "overnight"  # --base main sets it to main
HUMAN_BRANCH = "main"
ISSUE_LABEL = "bot-task"
CLAIM_NOTE = "\n## Claimed\n"
SIZE_LINE = re.compile(r"^\W*size\W+([SML])\b", re.M | re.I)

args = None
ROOT = Path()


def log(msg):
    print(f"[{datetime.now():%H:%M:%S}] {msg}", flush=True)


def git(*a, check=True):
    env = dict(os.environ, GIT_TERMINAL_PROMPT="0")
    r = subprocess.run(["git", *a], cwd=ROOT, env=env, capture_output=True, encoding="utf-8", errors="replace", timeout=300)
    if check and r.returncode:
        raise RuntimeError(f"git {' '.join(a)}: {r.stderr.strip()}")
    return r


def sync():
    git("fetch", "-q", "--prune", "origin")  # drops deleted task branches, so freed tasks show as free
    git("checkout", "-qf", BRANCH)
    git("reset", "-q", "--hard", f"origin/{BRANCH}")
    git("clean", "-qfd")


def commit_and_push(message):
    """Commit what is staged and push. On a race with a worker, rebase and retry."""
    if args.dry_run:
        log(f"(dry run) would commit: {message.splitlines()[0]}")
        return
    git("commit", "-qm", message + f"\nModel: {args.model} (local)")
    for _ in range(5):
        changed = git("diff", "--name-only", f"origin/{BRANCH}", "HEAD").stdout.split()
        if BRANCH == HUMAN_BRANCH and not all(f.startswith("tasks/") for f in changed):
            raise RuntimeError(f"refusing to push {HUMAN_BRANCH}: only files under tasks/ may go there directly")
        if not git("push", "-q", "origin", BRANCH, check=False).returncode:
            return
        time.sleep(3)
        git("pull", "-q", "--rebase", "origin", BRANCH)
    raise RuntimeError("push failed 5 times")


def tasks(folder):
    return sorted((ROOT / "tasks" / folder).glob("*.md"))


def slug_of(path):
    return path.stem.split("_", 2)[-1]


def slugify(title):
    return re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")[:50]


def read(rel, limit):
    p = ROOT / rel
    return p.read_text(encoding="utf-8", errors="replace")[:limit] if p.exists() else ""


def gh(*a, timeout=120):
    return subprocess.run(["gh", *a], cwd=ROOT, capture_output=True, encoding="utf-8", errors="replace", timeout=timeout)


def open_issue(title, task_text, file_name):
    """Open the GitHub issue for a task going into main's queue. Return its number, or None."""
    if args.dry_run:
        log(f"(dry run) would open issue: {title}")
        return "0"
    gh("label", "create", ISSUE_LABEL, "--color", "C5DEF5", "--force",
       "--description", "Written by a bot; a bot worker opens a pull request for it", timeout=60)
    body = (f"{task_text.strip()}\n\n---\nBot task `tasks/todo/{file_name}` on `{HUMAN_BRANCH}`. A worker running "
            f"`bots/bot.py work --base {HUMAN_BRANCH}` takes it and opens a pull request that closes this issue.\n")
    r = gh("issue", "create", "--title", title, "--body", body, "--label", ISSUE_LABEL)
    match = re.search(r"/issues/(\d+)", r.stdout)
    if r.returncode or not match:
        log(f"couldn't open an issue: {(r.stderr or r.stdout).strip()[-300:]}")
        return None
    return match.group(1)


def with_issue_line(task_text, number):
    """Put "GitHub issue #N." under the Size line (or the title), so the worker's pull request closes the issue."""
    line = f"GitHub issue #{number}."
    anchor = SIZE_LINE.search(task_text) or re.search(r"^#\s.*$", task_text, re.M)
    if not anchor:
        return f"{line}\n\n{task_text}"
    end = task_text.find("\n", anchor.end())
    end = len(task_text) if end < 0 else end
    rest = task_text[end:]
    return f"{task_text[:end]}\n\n{line}{'' if rest.startswith(chr(10) * 2) else chr(10)}{rest}"


def push_task_with_issue(path, task_text, title, message):
    """Write a task file to main's queue with its issue and push it. If the push fails, close the issue."""
    issue = open_issue(title, task_text, path.name)
    if issue is None:
        return False
    path.write_text(with_issue_line(task_text, issue), encoding="utf-8")
    git("add", "-A", "--", "tasks")
    try:
        commit_and_push(message.replace("\n\nWhat: ", f"\n\nWhat: (issue #{issue}) ", 1))
    except RuntimeError:
        if not args.dry_run:
            gh("issue", "close", issue, "--reason", "not planned", "--comment",
               "The orchestrator couldn't push the task file, so nothing will pick this up.")
        raise
    log(f"opened issue #{issue} for {slug_of(path)}")
    return True


def claim_branches():
    """main mode: remote task/<file stem> branches, i.e. claimed tasks. Maps branch name to last commit time."""
    out = git("for-each-ref", "--format=%(refname:lstrip=3) %(committerdate:unix)", "refs/remotes/origin/task/").stdout
    return {line.rsplit(" ", 1)[0]: int(line.rsplit(" ", 1)[1]) for line in out.splitlines() if " " in line}


def available_tasks():
    """Tasks in todo/ that no worker has claimed. On main a claim is a branch, not a move to doing/."""
    todo = tasks("todo")
    if BRANCH != HUMAN_BRANCH:
        return todo
    claimed = claim_branches()
    return [p for p in todo if f"task/{p.stem}" not in claimed]


def cline_running():
    """True while a Cline run is in progress on this machine (the worker is using the model)."""
    if sys.platform != "win32":
        r = subprocess.run(["pgrep", "-f", "cline"], capture_output=True, text=True)
        return bool(r.stdout.strip())
    r = subprocess.run(["powershell", "-NoProfile", "-Command",
                        "(Get-CimInstance Win32_Process -Filter \"Name='node.exe'\" | "
                        "Where-Object { $_.CommandLine -match 'cline' }).Count"],
                       capture_output=True, text=True, timeout=60)
    return (r.stdout.strip() or "0") != "0"


def wait_for_worker():
    """Take turns with the worker: let its current Cline run finish before using the shared model."""
    if args.no_wait:
        return
    waited = False
    while cline_running():
        if not waited:
            log("the worker is using the model, waiting for its turn to end")
            waited = True
        time.sleep(20)


def loaded_context():
    """The context size the shared model is loaded with right now (Ollama only), or None.

    Asking for the same size means Ollama answers from the copy already in VRAM. A different size (Cline asks for
    its own) would make Ollama reload the whole model on every turn change."""
    base = args.url.rsplit("/v1", 1)[0]
    try:
        with urllib.request.urlopen(base + "/api/ps", timeout=10) as res:
            for m in json.load(res).get("models", []):
                if m.get("name") in (args.model, args.model + ":latest") or m.get("model") == args.model:
                    return m.get("context_length")
    except (OSError, ValueError):
        pass
    return None


def chat(prompt):
    """One request. Uses Ollama's own API when the model is loaded (to match its context), else /v1."""
    ctx = loaded_context()
    if ctx:
        base = args.url.rsplit("/v1", 1)[0]
        body = {"model": args.model, "stream": False, "messages": [{"role": "user", "content": prompt}],
                "options": {"num_ctx": ctx, "temperature": 0.3}}
        req = urllib.request.Request(base + "/api/chat", data=json.dumps(body).encode(),
                                     headers={"Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=1800) as res:
            reply = json.load(res)
        return reply["message"].get("content") or "", reply.get("done_reason")
    body = {"model": args.model, "temperature": 0.3, "messages": [{"role": "user", "content": prompt}]}
    req = urllib.request.Request(args.url + "/chat/completions", data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=1800) as res:
        choice = json.load(res)["choices"][0]
    return choice["message"]["content"] or "", choice.get("finish_reason")


def ask_model(prompt):
    wait_for_worker()
    for attempt in (1, 2):
        content, finish = chat(prompt)
        if finish == "length":
            log("the model ran out of context before finishing; its reply may be cut short")
        text = content.split("</think>")[-1].strip()
        if text:
            return text
        # A thinking model sometimes spends the whole turn thinking and answers nothing. Ask once more.
        if attempt == 1:
            log("the model thought but gave no answer, asking again")
    return ""


# ---------- 1. stale claims ----------

def last_activity(path):
    """Unix time of the last sign of life for a claimed task, from any machine:
    the newest commit that touched its file on `overnight` (the claim, or a re-claim), and the newest commit on
    any `task/<name>_*` branch a worker pushed for it."""
    rel = path.relative_to(ROOT).as_posix()
    times = [int(git("log", "-1", "--format=%ct", "--", rel).stdout.strip() or 0)]
    branches = git("for-each-ref", "--format=%(committerdate:unix)",
                   f"refs/remotes/origin/task/{path.stem}_*").stdout.split()
    times += [int(t) for t in branches if t.isdigit()]
    return max(times) or time.time()


def claimed_by(text):
    match = re.search(r"By `([^`]+)`", text.split(CLAIM_NOTE, 1)[1]) if CLAIM_NOTE in text else None
    return match.group(1) if match else "an unknown worker"


def free_stale_branches():
    """main mode: delete task/<name> branches with no pull request and no commit for --stale-minutes."""
    git("fetch", "-q", "--prune", "origin")
    now = time.time()
    todo = {p.stem for p in tasks("todo")}
    for branch, when in claim_branches().items():
        stem = branch[len("task/"):]
        minutes = (now - when) / 60
        if stem not in todo or minutes < args.stale_minutes:
            continue
        prs = gh("pr", "list", "--head", branch, "--state", "all", "--json", "number")
        if prs.returncode or prs.stdout.strip() not in ("", "[]"):
            continue  # it has a pull request (or gh failed): a human decides
        log(f"no activity for {minutes:.0f} min on {branch} and no pull request, freeing the task")
        if not args.dry_run:
            git("push", "-q", "origin", "--delete", branch, check=False)


def requeue_stale():
    """Return tasks that any worker claimed and then abandoned: no activity for --stale-minutes."""
    if BRANCH == HUMAN_BRANCH:
        return free_stale_branches()
    now = time.time()
    for path in tasks("doing"):
        minutes = (now - last_activity(path)) / 60
        if minutes < args.stale_minutes:
            continue
        full = path.read_text(encoding="utf-8", errors="replace")
        worker = claimed_by(full)
        text = full.split(CLAIM_NOTE, 1)[0].rstrip() + "\n"
        log(f"no activity for {minutes:.0f} min from {worker}, returning to the queue: {slug_of(path)}")
        if args.dry_run:
            continue
        (ROOT / "tasks" / "todo" / path.name).write_text(text, encoding="utf-8")
        path.unlink()
        git("add", "-A", "--", "tasks")
        commit_and_push(f"chore: return stale task {slug_of(path)}\n\nWhat: {args.name} moved it from tasks/doing "
                        f"back to tasks/todo\nWhy: claimed by {worker}, no activity for {minutes:.0f} minutes "
                        f"(no commit on overnight or on its task branch); the worker probably stopped\n"
                        f"Test: not applicable")


# ---------- shared context for the model ----------

def context():
    names = lambda folder: ", ".join(slug_of(p) for p in tasks(folder)[-25:]) or "none"
    failures = "\n\n".join(p.read_text(encoding="utf-8", errors="replace")[-500:] for p in tasks("failed")[-3:])
    files = git("ls-files", "--", "src", "tests").stdout[:4000]
    return f"""# Goals
{read("GOALS.md", 3000)}

# Orchestrator plan (bots/orchestrator.md)
{read("bots/orchestrator.md", 5000)}

# Source and test files
{files}

# Queued: {names("todo")}
# In progress: {names("doing")}
# Done: {names("done")}
# Failed: {names("failed")}

# The last failures (end of each file)
{failures}
"""


RULES = """Rules for every task:
- Small and concrete: a local coding model must finish it in under 30 minutes.
- Name the exact files to read and change. Never ask for edits to bots/, tasks/, PLAN.md, AGENTS.md or GOALS.md.
- "Done when" must be checkable by `npm run check` (typecheck, lint, tests): ask for a unit test.
- Tests live in tests/unit/<area>/<name>.test.ts (or tests/integration/). Vitest runs nothing else.
- Size: S = one small function, test or fixture. M = a few files. L = a feature. Prefer S.
- Never repeat something queued, in progress or done. A smaller version of a failed task is fine."""


# ---------- 2. proposals ----------

def review_proposal(path):
    proposal = path.read_text(encoding="utf-8", errors="replace")
    reply = ask_model(f"""You are the orchestrator for coding agents on a hackathon project. A coder proposed the
follow-up task below. Decide whether it should go into the work queue.

{RULES}

Reply in exactly this format and nothing else:
DECISION: ACCEPT or REJECT
SIZE: S, M or L
REASON: one sentence

# Proposed task
{proposal[:4000]}

{context()}""")
    decision = re.search(r"^\W*DECISION\W+(ACCEPT|REJECT)", reply, re.M | re.I)
    size = SIZE_LINE.search(reply)
    reason = re.search(r"^\W*REASON\W+(.+)$", reply, re.M | re.I)
    if not decision:
        log(f"could not read the review of {slug_of(path)}, leaving it. Reply began:\n{reply[:400]}")
        return
    accept = decision.group(1).upper() == "ACCEPT"
    why = reason.group(1).strip() if reason else "no reason given"
    log(f"{'accepted' if accept else 'rejected'} proposal {slug_of(path)}: {why}")
    if args.dry_run:
        return
    message = (f"chore: {'accept' if accept else 'reject'} proposed task {slug_of(path)}\n\n"
               f"What: {args.name} moved it to tasks/{'todo' if accept else 'rejected'}\nWhy: {why}\nTest: not applicable")
    if accept:
        body = proposal if SIZE_LINE.search(proposal) else re.sub(
            r"^(# .+\n)", rf"\1Size: {size.group(1).upper() if size else 'S'}\n", proposal, count=1)
        if BRANCH == HUMAN_BRANCH:
            heading = re.match(r"#\s+(.+)", body.strip())
            path.unlink()
            push_task_with_issue(ROOT / "tasks" / "todo" / path.name, body,
                                 heading.group(1).strip() if heading else slug_of(path), message)
            return
        (ROOT / "tasks" / "todo" / path.name).write_text(body, encoding="utf-8")
    else:
        (ROOT / "tasks" / "rejected").mkdir(exist_ok=True)
        (ROOT / "tasks" / "rejected" / path.name).write_text(proposal.rstrip() + f"\n\n## Rejected\n{why}\n", encoding="utf-8")
    path.unlink()
    git("add", "-A", "--", "tasks")
    commit_and_push(message)


# ---------- 3. new tasks ----------

MODES = ["review", "untested", "improve", "plan"]
FILE_LIMIT = 12000  # characters of a source file shown to the model


def source_files():
    """Plain TypeScript under src/lib and src/components: the code a unit test can reach."""
    out = git("ls-files", "--", "src/lib", "src/components").stdout.split()
    return [f for f in out if re.search(r"\.tsx?$", f) and not f.endswith(".d.ts")]


def recently_targeted():
    """Files named in queued, in-progress or recent tasks, so two tasks don't pile onto one file."""
    text = " ".join(p.read_text(encoding="utf-8", errors="replace") for f in ("todo", "doing") for p in tasks(f))
    text += " ".join(p.read_text(encoding="utf-8", errors="replace") for p in tasks("done")[-10:])
    return text


def untested_files():
    tests = " ".join((ROOT / f).read_text(encoding="utf-8", errors="replace")
                     for f in git("ls-files", "--", "tests").stdout.split() if f.endswith((".ts", ".tsx")))
    out = []
    for f in source_files():
        module = re.sub(r"\.tsx?$", "", f[len("src/"):])  # lib/obd/vin
        if f.endswith(".ts") and f"@/{module}\"" not in tests and f"@/{module}'" not in tests:
            out.append(f)
    return out


def pick_file(candidates):
    busy = recently_targeted()
    fresh = [f for f in candidates if f not in busy] or candidates
    return random.choice(fresh) if fresh else None


def mode_brief(mode):
    """What to look for in this mode, plus the file to look at. None when the mode has nothing to work on."""
    if mode == "plan":
        return "Write exactly ONE new task that moves the orchestrator plan forward, following its priorities."
    path = pick_file(untested_files() if mode == "untested" else source_files())
    if not path:
        return None
    code = read(path, FILE_LIMIT)
    ask = {
        "review": "Read this file closely and find ONE real problem: a bug, a missed edge case (empty input, "
                  "nulls, units, rounding, timeouts), or missing error handling. Write exactly ONE task that fixes "
                  "it and adds a test that would have caught it. If the file looks correct, pick its weakest spot.",
        "untested": "No unit test imports this file. Write exactly ONE task to add unit tests for its exported "
                    "functions: normal cases, edge cases and invalid input. Name the test file.",
        "improve": "Find ONE general improvement to this file: clearer names or structure, stronger input "
                   "validation, better error messages, accessibility, or user-facing copy that is plainer and "
                   "calmer. Keep behaviour the same unless it is wrong. Write exactly ONE task for it.",
    }[mode]
    return f"{ask}\n\n# File: {path}\n```ts\n{code}\n```"


def write_task(mode):
    brief = mode_brief(mode)
    if brief is None:
        log(f"nothing to do for {mode}, skipped")
        return False
    reply = ask_model(f"""You are the orchestrator for coding agents on a hackathon project. The work queue is
almost empty, and you are filling it. {brief}

{RULES}

Reply in exactly this format and nothing else:
TITLE: <short title>
Size: S, M or L
## Why
## Read first
## What to change
## Done when

{context()}""")
    title = re.search(r"^\W*TITLE\W+(.+)$", reply, re.M | re.I)
    slug = slugify(title.group(1)) if title else ""
    if not slug or not re.search(r"^\W*done when", reply, re.M | re.I):
        log(f"reply was not in the task format, skipped. It began:\n{reply[:400]}")
        return False
    taken = {slug_of(p) for f in ("todo", "doing", "done", "failed", "proposed", "rejected") for p in tasks(f)}
    if slug in taken:
        log(f"duplicate, skipped: {slug}")
        return False
    body = reply[title.end():].strip()
    if not SIZE_LINE.search(body):
        body = "Size: S\n\n" + body
    log(f"new task ({mode}): {title.group(1).strip()}")
    if args.dry_run:
        print(body[:1500] + "\n")
        return True
    path = ROOT / "tasks" / "todo" / f"{datetime.now():%m%d-%H%M%S}_{slugify(args.name)}_{slug}.md"
    heading = title.group(1).strip(" *")
    message = (f"docs: add task {slug}\n\nWhat: new {mode} task from {args.name}\n"
               f"Why: fewer than {args.min_todo} tasks were available\nTest: not tested (plan only)")
    if BRANCH == HUMAN_BRANCH:
        return push_task_with_issue(path, f"# {heading}\n{body}\n", heading, message)
    path.write_text(f"# {heading}\n{body}\n", encoding="utf-8")
    git("add", "--", str(path))
    commit_and_push(message)
    return True


next_mode = 0


def round_once():
    """Return claims that went stale, then, if fewer than --min-todo tasks are available, refill the queue."""
    global next_mode
    sync()
    requeue_stale()
    sync()
    available = len(available_tasks())
    if available >= args.min_todo:
        log(f"{available} tasks available, the workers have enough")
        return
    log(f"only {available} tasks available, the orchestrator's turn: refilling to {args.min_todo}")
    added = attempts = 0
    while available + added < args.min_todo and attempts < args.max_per_round:
        attempts += 1
        proposed = tasks("proposed")
        if proposed and not args.dry_run:
            review_proposal(proposed[0])
            sync()
            available, added = len(available_tasks()), 0
            continue
        mode = MODES[next_mode % len(MODES)]
        next_mode += 1
        if write_task(mode):
            added += 1
            if not args.dry_run:
                sync()  # the push may have pulled other machines' changes
                available, added = len(available_tasks()), 0


def main():
    global args, ROOT, BRANCH
    sys.stdout.reconfigure(errors="replace")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--repo", required=True, help="a separate clone of the repo, with an empty .botclone file")
    ap.add_argument("--url", default="http://localhost:11434/v1", help="OpenAI-compatible endpoint (Ollama by default)")
    ap.add_argument("--model", default="qwen3.8-worker", help="the same model the worker's Cline uses")
    ap.add_argument("--no-wait", action="store_true", help="don't wait for the local worker's Cline run to end")
    ap.add_argument("--name", default="local-orchestrator")
    ap.add_argument("--min-todo", type=int, default=3,
                    help="the orchestrator takes a turn and refills the queue when fewer than this are available")
    ap.add_argument("--max-per-round", type=int, default=6, help="most model calls in one refill")
    ap.add_argument("--stale-minutes", type=int, default=120, help="return a claimed task after this long")
    ap.add_argument("--wait", type=int, default=180, help="seconds between rounds")
    ap.add_argument("--hours", type=float, default=30)
    ap.add_argument("--once", action="store_true", help="run one round and stop")
    ap.add_argument("--dry-run", action="store_true", help="say what it would do; change nothing")
    ap.add_argument("--base", choices=["overnight", HUMAN_BRANCH], default="overnight",
                    help="the queue to fill. main: also open a GitHub issue per task; only tasks/ is pushed there")
    args = ap.parse_args()
    BRANCH = args.base
    ROOT = Path(args.repo).resolve()
    if BRANCH == HUMAN_BRANCH and gh("auth", "status").returncode:
        sys.exit("--base main opens GitHub issues with the gh CLI. Install it and run `gh auth login`.")
    if not (ROOT / ".botclone").exists():
        sys.exit(f"Refusing to run: {ROOT} needs an empty .botclone file. It resets that clone every round.")
    if (ROOT / ".git").exists() and Path(__file__).resolve().is_relative_to(ROOT):
        sys.exit("Run this from your main repo, pointing --repo at a separate clone.")

    end = time.time() + args.hours * 3600
    while time.time() < end:
        try:
            round_once()
        except Exception as e:  # keep going through network or model hiccups
            log(f"error: {e}")
        if args.once:
            break
        time.sleep(args.wait)


if __name__ == "__main__":
    main()
