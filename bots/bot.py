#!/usr/bin/env python3
"""Overnight agent loops. See bots/README.md.

  bot.py work  claims the oldest task it may take, runs Cline, checks, and merges.
               Several workers can run at once: a task is claimed by moving it to
               tasks/doing/ and pushing, and the first push wins.
               When the queue is empty it waits for the orchestrator (or plans its
               own task with --self-plan).
  bot.py plan  asks the local model for one task and pushes it (optional; the
               orchestrator normally writes the tasks).

  --base main  works from main's tasks/todo/ instead. Code never goes to main directly:
               each task becomes a pull request into main (a draft if the check failed)
               that closes the GitHub issues the task names, and pushing the task's
               branch is the claim. The planner opens a GitHub issue for each new task
               and pushes the task file to main; only files under tasks/ may be pushed
               there. Needs the gh CLI, logged in.

This script does all the git work. The models only write plans and code.
"""
import argparse
import json
import os
import random
import re
import shutil
import socket
import subprocess
import sys
import time
import urllib.request
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BRANCH = "overnight"  # the branch the bot works from; --base main sets it to main, which it never pushes
HUMAN_BRANCH = "main"
ISSUE_REF = re.compile(r"\bissues?\s+((?:#\d+[,\s]*(?:and\s+)?)+)", re.I)  # "GitHub issue #101", "issues #4 and #5"
TODO, DOING, DONE, FAILED, PROPOSED = (
    ROOT / "tasks" / n for n in ("todo", "doing", "done", "failed", "proposed"))
IDEA = ROOT / ".bot-new-task.md"  # the coder leaves a follow-up task here
MAX_FOLLOWUP_QUEUE = 60
SIZES = "SML"  # a task's "Size:" line; workers skip tasks above their --max-size
CLAIM_NOTE = "\n## Claimed\n"
# A task can carry files the coder must not change, usually the orchestrator's tests:
#   ## Fixed file `tests/unit/x.test.ts`
#   ```ts
#   ...
#   ```
FIXED_FILE = re.compile(r"^## Fixed file `([^`]+)`[ \t]*\n```[^\n]*\n(.*?)\n```", re.M | re.S)
# A Cline error line that means the coder never ran (a setup problem on this machine), not that the task was hard.
SETUP_ERROR = re.compile(
    r"^\s*error:?\s.*(?:unauthori[sz]ed|re-?authenticate|not logged in|api key|ECONNREFUSED|"
    r"connection (?:refused|error)|model (?:is )?not (?:found|loaded))", re.M | re.I)
ANSI = re.compile(r"\x1b\[[0-9;]*m")
# Cline stops a run when the model keeps making the same tool call, and reports it with this misleading line.
LOOP_ABORT = re.compile(r"^\s*\[abort\] aborted by another client", re.M)
LOOP_NOTE = ("The model got stuck repeating itself on both attempts (Cline prints this as "
             "\"aborted by another client\").")
RETRY_NOTE = ("An earlier attempt got stuck repeating the same step. Its files may already be there. "
              "Run `npm run check` first, then fix what it reports.\n\n")


class SetupError(Exception):
    """Cline can't work on this machine. The worker stops instead of failing every task in the queue."""


def setup_problem(cline_output):
    """The Cline error line that shows a setup problem, or None."""
    match = SETUP_ERROR.search(ANSI.sub("", cline_output or ""))
    return match.group(0).strip() if match else None


def got_stuck(cline_output):
    """True if the run ended because Cline's loop detector stopped it. Only the end of the output counts."""
    return bool(LOOP_ABORT.search(ANSI.sub("", cline_output or "")[-300:]))


SETUP_HELP = ("Run `cline auth`, choose LM Studio with base URL http://localhost:1234 and the loaded model, "
              "check that `cline \"say hello\"` answers, then restart this worker.")
PROTECTED = ["bots", "tasks", "GOALS.md", "PLAN.md", "AGENTS.md", ".gitignore"]  # the coder may not change these


def log(msg):
    print(f"[{datetime.now():%H:%M:%S}] {msg}", flush=True)


def run(cmd, timeout=600):
    env = dict(os.environ, GIT_TERMINAL_PROMPT="0")  # never hang on a password prompt
    return subprocess.run(cmd, cwd=ROOT, env=env, timeout=timeout, capture_output=True,
                          encoding="utf-8", errors="replace")


def git(*args, check=True):
    result = run(["git", *args])
    if check and result.returncode:
        raise RuntimeError(f"git {' '.join(args)}: {result.stderr.strip()}")
    return result


def sync():
    """Make this clone identical to the remote branch. Discards local changes."""
    git("fetch", "-q", "origin")
    git("checkout", "-qf", BRANCH)
    git("reset", "-q", "--hard", f"origin/{BRANCH}")
    git("clean", "-qfd")


def only_task_files():
    """True if every file this clone would push to main is under tasks/. Code reaches main only by pull request."""
    changed = git("diff", "--name-only", f"origin/{BRANCH}", "HEAD").stdout.split()
    return all(path.startswith("tasks/") for path in changed)


def push():
    for _ in range(5):
        if BRANCH == HUMAN_BRANCH and not only_task_files():
            raise RuntimeError(f"refusing to push {HUMAN_BRANCH}: only files under tasks/ may go there directly")
        if not git("push", "-q", "origin", BRANCH, check=False).returncode:
            return
        git("fetch", "-q", "origin")
        git("rebase", "-q", "--rebase-merges", f"origin/{BRANCH}")
    raise RuntimeError("push failed 5 times")


ISSUE_LABEL = "bot-task"


def open_issue(title, body):
    """Open a GitHub issue for a new task on main. Return its number, or None if gh failed."""
    run(["gh", "label", "create", ISSUE_LABEL, "--color", "C5DEF5", "--force",
         "--description", "Written by a bot; a bot worker opens a pull request for it"], timeout=60)
    r = run(["gh", "issue", "create", "--title", title, "--body", body, "--label", ISSUE_LABEL], timeout=120)
    match = re.search(r"/issues/(\d+)", r.stdout)
    if r.returncode or not match:
        log(f"couldn't open an issue: {(r.stderr or r.stdout).strip()[-300:]}")
        return None
    return match.group(1)


def close_issue(number, why):
    run(["gh", "issue", "close", number, "--reason", "not planned", "--comment", why], timeout=120)


def issue_body(task_text, file_name):
    return (f"{task_text.strip()}\n\n---\nBot task `tasks/todo/{file_name}` on `{HUMAN_BRANCH}`. A worker running "
            f"`bots/bot.py work --base {HUMAN_BRANCH}` takes it and opens a pull request that closes this issue.\n")


def with_issue_line(task_text, number):
    """Put "GitHub issue #N." under the task's Size line (or its title), so the worker's pull request closes it."""
    line = f"GitHub issue #{number}."
    size = re.search(r"^\W*size\W+[SML]\b.*$", task_text, re.M | re.I) or re.search(r"^#\s.*$", task_text, re.M)
    if not size:
        return f"{line}\n\n{task_text}"
    rest = task_text[size.end():]
    return f"{task_text[:size.end()]}\n\n{line}{'' if rest.startswith(chr(10) * 2) else chr(10)}{rest}"


def read(path, limit):
    path = ROOT / path
    return path.read_text(encoding="utf-8", errors="replace")[:limit] if path.exists() else ""


def slugify(title):
    return re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")[:50]


def names(folder, last=15):
    return [p.stem.split("_", 2)[-1] for p in sorted(folder.glob("*.md"))][-last:]


# ---------- planner ----------

def ask_model(url, model, prompt, max_tokens=None):
    def call(path, body=None):
        req = urllib.request.Request(
            url + path, data=json.dumps(body).encode() if body else None,
            headers={"Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=1800) as res:
            return json.load(res)

    if not model:
        model = next(m["id"] for m in call("/models")["data"] if "embed" not in m["id"])
    body = {"model": model, "temperature": 0.8, "messages": [{"role": "user", "content": prompt}]}
    if max_tokens:  # otherwise the loaded context length is the only limit
        body["max_tokens"] = max_tokens
    reply = call("/chat/completions", body)
    choice = reply["choices"][0]
    text = choice["message"]["content"] or ""
    if choice.get("finish_reason") == "length":
        log("the model hit its length limit before finishing (long thinking, context too small, or --max-tokens too low)")
    return text.split("</think>")[-1].strip()


def plan_once(args):
    sync()
    if len(list(TODO.glob("*.md"))) >= args.max_todo:
        log("queue is full, waiting")
        return

    failures = "\n\n".join(p.read_text(encoding="utf-8", errors="replace")[-600:]
                           for p in sorted(FAILED.glob("*.md"))[-3:])
    prompt = f"""You plan tasks for a coding agent working on a hackathon project.
Propose exactly ONE new task. Your focus: {args.focus}.

Rules:
- It must serve the goals below.
- It must be small: one change a coder can finish in under 30 minutes.
- It must not repeat anything queued, done, or failed. A smaller version of a failed task is fine.

Reply in this format and nothing else:
TITLE: <short title>
## Why
## What to change
## Done when

# Goals
{read("GOALS.md", 4000)}

# Files
{git("ls-files", "--", ".", ":!tasks", ":!bots").stdout[:4000]}

# README
{read("README.md", 2000)}

# Queued: {names(TODO)}
# Done: {names(DONE)}
# Failed: {names(FAILED)}
{failures}
"""
    text = ask_model(args.url, args.model, prompt, args.max_tokens)
    match = re.search(r"^\W*TITLE\b\W*(.+)$", text, re.M | re.I)
    slug = slugify(match.group(1)) if match else ""
    if not slug or not re.search(r"^\W*done when", text, re.M | re.I):
        log("reply was not in the task format, skipped. " +
            (f"It began:\n{text[:600]}" if text else "The reply was empty."))
        return
    if slug in names(TODO, 999) + names(DONE, 999) + names(FAILED, 999):
        log(f"duplicate, skipped: {slug}")
        return

    title = match.group(1).strip(" *")
    TODO.mkdir(parents=True, exist_ok=True)
    # Timestamp and machine name keep files unique, so planners never conflict.
    path = TODO / f"{datetime.now():%m%d-%H%M%S}_{slugify(args.name)}_{slug}.md"
    task_text = f"# {title}\n\n{text[match.end():].strip()}\n"
    issue = None
    if BRANCH == HUMAN_BRANCH:
        issue = open_issue(title, issue_body(task_text, path.name))
        if issue is None:
            return
        task_text = with_issue_line(task_text, issue)
    path.write_text(task_text, encoding="utf-8")
    git("add", str(path))
    git("commit", "-qm", f"docs: add task {slug}\n\nWhat: new task from planner {args.name}"
        f"{f' (issue #{issue})' if issue else ''}\nWhy: proposed for the {BRANCH} queue\nTest: not tested (plan only)")
    try:
        push()
    except RuntimeError:
        if issue:
            close_issue(issue, "The bot couldn't push the task file, so nothing will pick this up.")
        raise
    log(f"queued: {title}" + (f" (issue #{issue})" if issue else ""))


# ---------- worker ----------

def check():
    try:
        r = run([sys.executable, "bots/check.py"], timeout=900)
    except subprocess.TimeoutExpired:
        return False, "check timed out"
    return r.returncode == 0, (r.stdout + r.stderr)[-1500:]


def run_cline(task, minutes):
    IDEA.unlink(missing_ok=True)
    (ROOT / ".bot-task.md").write_text(
        "Implement the task below in this repository.\n"
        "- Follow AGENTS.md. PLAN.md is large: read only the sections the task names.\n"
        "- Make the smallest change that satisfies 'Done when'.\n"
        "- Do not run git commands. Commits are handled for you.\n"
        "- Write files with your file-writing tools, never with shell commands such as echo, Out-File or Set-Content.\n"
        "- Never stop or kill processes (Stop-Process, taskkill, kill).\n"
        "- A file the task says to create does not exist yet. Write it early, then run `npm run check` and fix "
        "what it reports.\n"
        "- Never repeat a command or file read that gave the same result. Try something different: Cline stops "
        "the run after a few identical calls.\n"
        f"- Do not edit {', '.join(PROTECTED)}.\n"
        "- Do not touch files outside this repository.\n"
        "- Update README.md if setup, structure, or behaviour changes.\n"
        "- Files under a '## Fixed file' heading are already written. Do not edit them: make them pass.\n"
        "- If you see other needed work outside this task, do not do it now. Describe ONE follow-up in "
        f"{IDEA.name} as '# Title', '## Why', '## What to change', '## Done when'.\n\n"
        + task, encoding="utf-8")
    cline = shutil.which("cline")
    try:
        r = run([cline, "--auto-approve", "true", "--retries", "5",
                 "--timeout", str(minutes * 60),
                 "Read the file .bot-task.md and complete the task in it."],
                timeout=minutes * 60 + 120)
        out = (r.stdout + r.stderr).strip()
        log("cline finished: " + out[-300:])
        return out[-1200:]
    except subprocess.TimeoutExpired:
        log("cline timed out")
        return f"cline timed out after {minutes} minutes"


def queue_followup():
    """Save the coder's follow-up note in tasks/proposed/ for the orchestrator to review.

    Proposals never go straight into todo/: unreviewed tasks are what filled the queue with noise."""
    if not IDEA.exists():
        return
    text = IDEA.read_text(encoding="utf-8", errors="replace").strip()
    IDEA.unlink()
    match = re.match(r"#\s+(.+)", text)
    slug = slugify(match.group(1)) if match else ""
    if not slug or "## Done when" not in text:
        log("follow-up was not in the task format, skipped")
    elif len(list(PROPOSED.glob("*.md"))) >= MAX_FOLLOWUP_QUEUE:
        log("too many proposals waiting for review, follow-up dropped")
    else:
        PROPOSED.mkdir(parents=True, exist_ok=True)
        (PROPOSED / f"{datetime.now():%m%d-%H%M%S}_followup_{slug}.md").write_text(text + "\n", encoding="utf-8")
        log(f"proposed follow-up: {slug}")


def finish(task_path, dest, note):
    dest.mkdir(parents=True, exist_ok=True)
    target = dest / task_path.name
    task_path.rename(target)
    with target.open("a", encoding="utf-8") as f:
        f.write(f"\n## Result\n{note}\n")
    git("add", "-A", "--", "tasks")


def write_fixed_files(task):
    """Write the task's fixed files. Called before the coder runs, so it can run the orchestrator's tests,
    and again after, so it can't weaken them to pass. Only paths under tests/ are allowed."""
    tests = (ROOT / "tests").resolve()
    for rel, body in FIXED_FILE.findall(task):
        path = (ROOT / rel).resolve()
        if not path.is_relative_to(tests):
            log(f"ignored a fixed file outside tests/: {rel}")
            continue
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(body + "\n", encoding="utf-8")


def task_size(text):
    """S, M or L from the task's "Size:" line. Tasks without one count as M."""
    match = re.search(r"^\W*size\W+([SML])\b", text, re.M | re.I)
    return match.group(1).upper() if match else "M"


def claim(args):
    """Move the first task this worker may take into tasks/doing/ and push. Return its new path.

    The push is the lock: if another worker (or the orchestrator) pushed first, ours is rejected,
    so we sync and try again. Two workers can never both own a task."""
    allowed = SIZES[:SIZES.index(args.max_size) + 1]
    for _ in range(8):
        sync()
        path = next((p for p in sorted(TODO.glob("*.md"))
                     if task_size(p.read_text(encoding="utf-8", errors="replace")) in allowed), None)
        if path is None:
            return None
        DOING.mkdir(parents=True, exist_ok=True)
        target = DOING / path.name
        path.rename(target)
        with target.open("a", encoding="utf-8") as f:
            f.write(f"{CLAIM_NOTE}By `{args.name}` at {datetime.now():%Y-%m-%d %H:%M}.\n")
        git("add", "-A", "--", "tasks")
        slug = path.stem.split("_", 2)[-1]
        git("commit", "-qm", f"chore: claim task {slug}\n\nWhat: {args.name} moved it to tasks/doing\n"
            f"Why: one worker per task\nTest: not applicable")
        if not git("push", "-q", "origin", BRANCH, check=False).returncode:
            return target
        log("someone else pushed first, trying again")
        time.sleep(random.uniform(1, 5))
    return None


def return_task(name, slug, worker):
    """Put a claimed task back in tasks/todo/ with no result, for another worker to take."""
    sync()  # drops this attempt's working-tree changes
    path = DOING / name
    if not path.exists():
        return
    TODO.mkdir(parents=True, exist_ok=True)
    text = path.read_text(encoding="utf-8").split(CLAIM_NOTE, 1)[0].rstrip() + "\n"
    (TODO / name).write_text(text, encoding="utf-8")
    path.unlink()
    git("add", "-A", "--", "tasks")
    git("commit", "-qm", f"chore: return task {slug}\n\nWhat: {worker} put it back in tasks/todo\n"
        "Why: Cline isn't working on that machine, so the task wasn't tried\nTest: not applicable")
    push()


def smoke_test_cline():
    """Ask Cline for one word, to catch a missing login or a stopped LM Studio before taking any task."""
    try:
        r = run([shutil.which("cline"), "--timeout", "240", "--retries", "1",
                 "Reply with the single word READY. Do not run any tools and do not change any files."],
                timeout=300)
        return (r.stdout + r.stderr).strip()
    except subprocess.TimeoutExpired:
        return ""


def work_once(args):
    """Return None if idle, True if the task was merged, False if it failed."""
    claimed = claim(args)
    if claimed is None:
        return None
    slug = claimed.stem.split("_", 2)[-1]
    task = claimed.read_text(encoding="utf-8").split(CLAIM_NOTE, 1)[0]
    branch = f"task/{claimed.stem}_{datetime.now():%H%M%S}"
    base = git("rev-parse", "HEAD").stdout.strip()
    log(f"working on {slug}")
    git("checkout", "-qb", branch)
    write_fixed_files(task)
    cline_out = run_cline(task, args.minutes)
    if got_stuck(cline_out):  # a fresh session usually starts without the habit that trapped the last one
        log(f"the model got stuck in a loop on {slug}, trying once more")
        write_fixed_files(task)
        cline_out = run_cline(RETRY_NOTE + task, args.minutes)
    problem = setup_problem(cline_out)
    if problem:  # the task was never tried: give it back rather than marking it failed
        return_task(claimed.name, slug, args.name)
        raise SetupError(f"Cline isn't working on this machine ({problem}), so {slug} went back to the queue. "
                         + SETUP_HELP)

    # Whatever the agent did with git, put its file changes on the task branch.
    git("symbolic-ref", "HEAD", f"refs/heads/{branch}")
    git("reset", "-q", base)
    git("checkout", "-q", base, "--", *[p for p in PROTECTED if (ROOT / p).exists()])
    git("clean", "-qfd", "--", *PROTECTED)
    write_fixed_files(task)  # undo any edits the coder made to them
    git("add", "-A")

    changed = git("diff", "--cached", "--quiet", check=False).returncode != 0
    ok, output = check() if changed else (False, "the agent changed no files")
    if changed:
        git("commit", "-qm", f"feat: {slug.replace('-', ' ')}\n\nWhat: agent implementation of "
            f"task {claimed.name}\nWhy: queued by the orchestrator\n"
            f"Test: bots/check.py {'passed' if ok else 'FAILED'}")
        git("push", "-q", "origin", branch)

    sync()
    task_path = DOING / claimed.name
    if not task_path.exists():  # the orchestrator took the task back while we worked
        IDEA.unlink(missing_ok=True)
        log(f"{slug} was withdrawn while in progress; " + (f"code left on {branch}" if changed else "no code"))
        return None
    if ok:
        ok = not git("merge", "-q", "--no-ff", "--no-commit", branch, check=False).returncode
        if not ok:
            output = "merge conflict"
            git("merge", "--abort", check=False)
    queue_followup()  # committed together with the task result
    if ok:
        finish(task_path, DONE, f"Merged from `{branch}` by `{args.name}`.")
        git("commit", "-qm", f"chore: merge task {slug}\n\nWhat: merged {branch}\n"
            f"Why: checks passed\nTest: bots/check.py passed")
    else:
        where = f"Code is on `{branch}`." if changed else "No branch."
        note = f"{where} Worker: `{args.name}`.\n\n```\n{output}\n```"
        if got_stuck(cline_out):
            note = f"{LOOP_NOTE} {note}"
        if cline_out:  # tells the orchestrator why, e.g. when the agent changed no files
            note += "\n\nEnd of the Cline output:\n\n```\n" + cline_out.replace("```", "'''") + "\n```"
        finish(task_path, FAILED, note)
        git("commit", "-qm", f"chore: mark task {slug} failed\n\nWhat: moved to tasks/failed\n"
            f"Why: it did not pass\nTest: not applicable")
    push()
    log(f"{'merged' if ok else 'failed'}: {slug}")
    return ok


# ---------- worker on main: one pull request per task ----------

def remote_branches():
    out = git("ls-remote", "--heads", "origin").stdout
    return {line.split("refs/heads/", 1)[1] for line in out.splitlines() if "refs/heads/" in line}


def issue_numbers(task):
    """The GitHub issues a task names, e.g. "GitHub issue #101" or "issues #4 and #5"."""
    found = []
    for group in ISSUE_REF.findall(task):
        found += [n for n in re.findall(r"#(\d+)", group) if n not in found]
    return found


def claim_on_main(args):
    """Claim the first task in main's tasks/todo/ that has no task/<name> branch yet. Return (path, branch).

    The claim is a commit (unique: it names this worker and the time) pushed as a new branch. If another worker
    pushed that branch first, ours is rejected, so two workers never own a task. main itself is never pushed."""
    allowed = SIZES[:SIZES.index(args.max_size) + 1]
    for _ in range(8):
        sync()
        taken = remote_branches()
        path = next((p for p in sorted(TODO.glob("*.md"))
                     if f"task/{p.stem}" not in taken
                     and task_size(p.read_text(encoding="utf-8", errors="replace")) in allowed), None)
        if path is None:
            return None
        branch = f"task/{path.stem}"
        git("checkout", "-qB", branch)
        DOING.mkdir(parents=True, exist_ok=True)
        target = DOING / path.name
        path.rename(target)
        with target.open("a", encoding="utf-8") as f:
            f.write(f"{CLAIM_NOTE}By `{args.name}` at {datetime.now():%Y-%m-%d %H:%M}.\n")
        git("add", "-A", "--", "tasks")
        slug = path.stem.split("_", 2)[-1]
        git("commit", "-qm", f"chore: claim task {slug}\n\nWhat: {args.name} moved it to tasks/doing\n"
            f"Why: one worker per task; this branch is the claim\nTest: not applicable")
        if not git("push", "-q", "origin", branch, check=False).returncode:
            return target, branch
        log("someone else claimed it first, trying again")
        time.sleep(random.uniform(1, 5))
    return None


def open_pull_request(branch, task_name, task, ok, output, args):
    """Open a pull request into main. A failed task opens as a draft that only mentions its issues."""
    heading = re.match(r"#\s+(.+)", task.strip())
    title = heading.group(1).strip() if heading else task_name
    issues = issue_numbers(task)
    links = "".join(f"{'Closes' if ok else 'Related to'} #{n}\n" for n in issues)
    output = output.replace("```", "'''")
    body = (f"{links}\nAgent implementation of task `{task_name}`, by worker `{args.name}`.\n\n"
            f"`bots/check.py`: {'passed' if ok else 'FAILED, so this is a draft'}.\n\n```\n{output}\n```\n\n"
            "Review it before merging. Merging also moves the task file to "
            f"`tasks/{'done' if ok else 'failed'}/`. To retry a failed task instead, close this pull request "
            f"and delete the `{branch}` branch.\n")
    cmd = ["gh", "pr", "create", "--base", HUMAN_BRANCH, "--head", branch,
           "--title", f"{'feat' if ok else 'failed'}: {title}", "--body", body]
    if not ok:
        cmd.append("--draft")
    r = run(cmd, timeout=120)
    if r.returncode:
        log(f"couldn't open the pull request, the code is on {branch}: {r.stderr.strip()[-300:]}")
    else:
        log(f"opened {r.stdout.strip()}")


def work_once_on_main(args):
    """Like work_once, but the result is a pull request into main, not a merge.

    Return None if idle, True if the check passed, False if it failed."""
    claimed = claim_on_main(args)
    if claimed is None:
        return None
    task_path, branch = claimed
    slug = task_path.stem.split("_", 2)[-1]
    task = task_path.read_text(encoding="utf-8").split(CLAIM_NOTE, 1)[0]
    base = git("rev-parse", "HEAD").stdout.strip()  # the claim commit
    log(f"working on {slug} for main")
    write_fixed_files(task)
    cline_out = run_cline(task, args.minutes)
    if got_stuck(cline_out):
        log(f"the model got stuck in a loop on {slug}, trying once more")
        write_fixed_files(task)
        cline_out = run_cline(RETRY_NOTE + task, args.minutes)
    problem = setup_problem(cline_out)
    if problem:  # never tried: drop the claim so the task is free again
        git("push", "-q", "origin", "--delete", branch, check=False)
        sync()
        raise SetupError(f"Cline isn't working on this machine ({problem}), so {slug} is free again. "
                         + SETUP_HELP)

    # Whatever the agent did with git, put its file changes on the task branch.
    git("symbolic-ref", "HEAD", f"refs/heads/{branch}")
    git("reset", "-q", base)
    git("checkout", "-q", base, "--", *[p for p in PROTECTED if (ROOT / p).exists()])
    git("clean", "-qfd", "--", *PROTECTED)
    write_fixed_files(task)
    git("add", "-A")

    changed = git("diff", "--cached", "--quiet", check=False).returncode != 0
    ok, output = check() if changed else (False, "the agent changed no files")
    if changed:
        git("commit", "-qm", f"feat: {slug.replace('-', ' ')}\n\nWhat: agent implementation of "
            f"task {task_path.name}\nWhy: queued in tasks/todo on {HUMAN_BRANCH}\n"
            f"Test: bots/check.py {'passed' if ok else 'FAILED'}")
    queue_followup()
    note = f"Pull request from `{branch}` by `{args.name}`."
    if not ok:
        note += f"\n\n```\n{output}\n```"
        if got_stuck(cline_out):
            note = f"{LOOP_NOTE} {note}"
        if cline_out:
            note += "\n\nEnd of the Cline output:\n\n```\n" + cline_out.replace("```", "'''") + "\n```"
    finish(task_path, DONE if ok else FAILED, note)
    git("commit", "-qm", f"chore: {'finish' if ok else 'mark failed'} task {slug}\n\n"
        f"What: moved to tasks/{'done' if ok else 'failed'}\nWhy: recorded when this pull request merges\n"
        f"Test: {'bots/check.py passed' if ok else 'not applicable'}")
    git("push", "-q", "origin", branch)
    open_pull_request(branch, task_path.name, task, ok, output, args)
    sync()
    log(f"{'ready for review' if ok else 'failed, draft opened'}: {slug}")
    return ok


# ---------- main ----------

def main():
    sys.stdout.reconfigure(errors="replace")
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("role", choices=["plan", "work"])
    ap.add_argument("--hours", type=float, default=8, help="stop after this long")
    ap.add_argument("--wait", type=int, default=300, help="seconds between planner rounds")
    ap.add_argument("--name", default=socket.gethostname().split(".")[0])
    ap.add_argument("--focus", default="features that make the demo better")
    ap.add_argument("--max-todo", type=int, default=8)
    ap.add_argument("--url", default="http://localhost:1234/v1")
    ap.add_argument("--model", help="model id; default is the first one LM Studio lists")
    ap.add_argument("--minutes", type=int, default=30, help="time limit per task")
    ap.add_argument("--max-size", choices=list(SIZES), default="L",
                    help="largest task size this worker takes (S for small models); default L")
    ap.add_argument("--poll", type=int, default=60,
                    help="seconds between queue checks while waiting for tasks")
    ap.add_argument("--self-plan", action="store_true",
                    help="when the queue is empty, plan a task with the local model instead of waiting")
    ap.add_argument("--max-tokens", type=int,
                    help="cap the planner reply, including thinking; default is no cap")
    ap.add_argument("--base", choices=["overnight", HUMAN_BRANCH], default="overnight",
                    help="overnight (default): take tasks there and merge them there. main: take tasks from "
                         "main and open a pull request into main for each one; new tasks get a GitHub issue")
    args = ap.parse_args()

    global BRANCH
    BRANCH = args.base
    on_main = BRANCH == HUMAN_BRANCH
    if on_main and (not shutil.which("gh") or run(["gh", "auth", "status"]).returncode):
        sys.exit("--base main opens issues and pull requests with the GitHub CLI. Install gh and run `gh auth login`.")

    # sync() deletes uncommitted work, so only run where the user has opted in.
    if not (ROOT / ".botclone").exists():
        sys.exit("Refusing to run: use a separate clone and create an empty .botclone file in it. "
                 "The bot deletes uncommitted changes.")
    if args.role == "work":
        if not shutil.which("cline"):
            sys.exit("cline CLI not found. Install it with: npm install -g cline")
        sync()
        ok, output = check()
        if not ok:
            sys.exit(f"bots/check.py fails on a clean {BRANCH} branch, fix that first:\n{output}")
        log("checking that Cline answers")
        reply = smoke_test_cline()
        problem = setup_problem(reply)
        if problem:
            sys.exit(f"Cline isn't working on this machine: {problem}\n{SETUP_HELP}")
        log("cline answered: " + (reply[-120:] or "(nothing before the time limit; continuing)"))

    end = time.time() + args.hours * 3600
    failures = 0
    idle = False
    while time.time() < end:
        pause = args.wait if args.role == "plan" else 10
        try:
            if args.role == "plan":
                plan_once(args)
            else:
                result = work_once_on_main(args) if on_main else work_once(args)
                if result is None and args.self_plan:
                    log("no tasks, thinking of one")
                    plan_once(args)
                    pause = 60
                elif result is None:
                    if not idle:
                        log(f"no tasks up to size {args.max_size}, waiting for the orchestrator")
                    idle, pause = True, args.poll
                else:
                    idle = False
                    failures = 0 if result else failures + 1
        except SetupError as e:
            sys.exit(str(e))
        except Exception as e:  # keep going through network or model hiccups
            log(f"error: {e}")
            failures += 1
            pause = 60
        if args.role == "work" and failures >= 5:
            sys.exit("5 failures in a row, stopping. Check the log and tasks/failed.")
        time.sleep(pause)
    log("time is up")


if __name__ == "__main__":
    main()
