#!/usr/bin/env python3
"""A local-model orchestrator for the overnight workers (bots/README.md on the `overnight` branch).

It does the routine parts of the orchestrator's job, so the workers never sit idle or stuck:

  1. Stale claims: a task left in tasks/doing/ longer than --stale-minutes (its worker died or was
     stopped) goes back to tasks/todo/, without the claim note.
  2. Proposals: while the queue is short, the model reviews the oldest file in tasks/proposed/ and
     either moves it into tasks/todo/ with a Size line, or moves it to tasks/rejected/ with a reason.
  3. New tasks: while the queue is still short and nothing is proposed, the model writes one new task
     from GOALS.md, bots/orchestrator.md and what is done and failed.

It only pushes to `overnight`, and only moves or adds files under tasks/. It never edits code.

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
import re
import subprocess
import sys
import time
import urllib.request
from datetime import datetime
from pathlib import Path

BRANCH = "overnight"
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
    git("fetch", "-q", "origin")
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


def ask_model(prompt):
    wait_for_worker()
    body = {"model": args.model, "temperature": 0.3, "messages": [{"role": "user", "content": prompt}]}
    req = urllib.request.Request(args.url + "/chat/completions", data=json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=1800) as res:
        choice = json.load(res)["choices"][0]
    if choice.get("finish_reason") == "length":
        log("the model ran out of context before finishing; its reply may be cut short")
    return (choice["message"]["content"] or "").split("</think>")[-1].strip()


# ---------- 1. stale claims ----------

def requeue_stale():
    now = time.time()
    for path in tasks("doing"):
        rel = path.relative_to(ROOT).as_posix()
        claimed_at = int(git("log", "-1", "--format=%ct", "--", rel).stdout.strip() or now)
        minutes = (now - claimed_at) / 60
        if minutes < args.stale_minutes:
            continue
        text = path.read_text(encoding="utf-8", errors="replace").split(CLAIM_NOTE, 1)[0].rstrip() + "\n"
        log(f"stale for {minutes:.0f} min, returning to the queue: {slug_of(path)}")
        if args.dry_run:
            continue
        (ROOT / "tasks" / "todo" / path.name).write_text(text, encoding="utf-8")
        path.unlink()
        git("add", "-A", "--", "tasks")
        commit_and_push(f"chore: return stale task {slug_of(path)}\n\nWhat: {args.name} moved it from tasks/doing "
                        f"back to tasks/todo\nWhy: claimed {minutes:.0f} minutes ago with no result; its worker "
                        f"probably stopped\nTest: not applicable")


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
    if accept:
        body = proposal if SIZE_LINE.search(proposal) else re.sub(
            r"^(# .+\n)", rf"\1Size: {size.group(1).upper() if size else 'S'}\n", proposal, count=1)
        (ROOT / "tasks" / "todo" / path.name).write_text(body, encoding="utf-8")
    else:
        (ROOT / "tasks" / "rejected").mkdir(exist_ok=True)
        (ROOT / "tasks" / "rejected" / path.name).write_text(proposal.rstrip() + f"\n\n## Rejected\n{why}\n", encoding="utf-8")
    path.unlink()
    git("add", "-A", "--", "tasks")
    commit_and_push(f"chore: {'accept' if accept else 'reject'} proposed task {slug_of(path)}\n\n"
                    f"What: {args.name} moved it to tasks/{'todo' if accept else 'rejected'}\nWhy: {why}\nTest: not applicable")


# ---------- 3. new tasks ----------

def write_task():
    reply = ask_model(f"""You are the orchestrator for coding agents on a hackathon project. The work queue is
almost empty. Write exactly ONE new task that moves the plan forward, following the plan's priorities.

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
        return
    taken = {slug_of(p) for f in ("todo", "doing", "done", "failed", "proposed", "rejected") for p in tasks(f)}
    if slug in taken:
        log(f"duplicate, skipped: {slug}")
        return
    body = reply[title.end():].strip()
    if not SIZE_LINE.search(body):
        body = "Size: S\n\n" + body
    log(f"new task: {title.group(1).strip()}")
    if args.dry_run:
        print(body[:1500])
        return
    path = ROOT / "tasks" / "todo" / f"{datetime.now():%m%d-%H%M%S}_{slugify(args.name)}_{slug}.md"
    path.write_text(f"# {title.group(1).strip(' *')}\n{body}\n", encoding="utf-8")
    git("add", "--", str(path))
    commit_and_push(f"docs: add task {slug}\n\nWhat: new task from {args.name}\nWhy: the queue was almost empty\n"
                    "Test: not tested (plan only)")


def round_once():
    sync()
    requeue_stale()
    sync()
    if len(tasks("todo")) >= args.min_todo:
        log(f"{len(tasks('todo'))} tasks queued, nothing to add")
        return
    proposed = tasks("proposed")
    if proposed:
        review_proposal(proposed[0])
    else:
        write_task()


def main():
    global args, ROOT
    sys.stdout.reconfigure(errors="replace")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--repo", required=True, help="a separate clone of the repo, with an empty .botclone file")
    ap.add_argument("--url", default="http://localhost:11434/v1", help="OpenAI-compatible endpoint (Ollama by default)")
    ap.add_argument("--model", default="qwen3.8-worker", help="the same model the worker's Cline uses")
    ap.add_argument("--no-wait", action="store_true", help="don't wait for the local worker's Cline run to end")
    ap.add_argument("--name", default="local-orchestrator")
    ap.add_argument("--min-todo", type=int, default=2, help="add or accept a task while fewer than this are queued")
    ap.add_argument("--stale-minutes", type=int, default=120, help="return a claimed task after this long")
    ap.add_argument("--wait", type=int, default=180, help="seconds between rounds")
    ap.add_argument("--hours", type=float, default=30)
    ap.add_argument("--once", action="store_true", help="run one round and stop")
    ap.add_argument("--dry-run", action="store_true", help="say what it would do; change nothing")
    args = ap.parse_args()
    ROOT = Path(args.repo).resolve()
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
