#!/usr/bin/env python3
"""Follow what the model is doing inside Cline: thinking, replies, tool calls and results.

  python bots/watch.py            follow the newest session, printing new messages as they arrive
  python bots/watch.py --all      print the newest session from the start, then follow it
  python bots/watch.py --list     list recent sessions
  python bots/watch.py <id>       print one session (an id from --list)

Read-only: it only reads Cline's session files in ~/.cline/data/sessions.
"""
import json
import sys
import time
from pathlib import Path

SESSIONS = Path.home() / ".cline" / "data" / "sessions"
DIM, CYAN, YELLOW, GREEN, RESET = "\033[2m", "\033[36m", "\033[33m", "\033[32m", "\033[0m"
MAX_RESULT = 600  # characters of each tool result to show


def sessions():
    return sorted((p for p in SESSIONS.iterdir() if p.is_dir()), key=lambda p: p.stat().st_mtime, reverse=True)


def meta(folder):
    try:
        return json.loads((folder / f"{folder.name}.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def messages(folder):
    try:
        data = json.loads((folder / f"{folder.name}.messages.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):  # missing, or caught mid-write
        return None
    return data if isinstance(data, list) else data.get("messages", [])


def show(message):
    role = message.get("role", "?")
    content = message.get("content")
    blocks = content if isinstance(content, list) else [{"type": "text", "text": content}]
    for b in blocks:
        kind = b.get("type")
        if kind == "thinking":
            print(f"{DIM}[thinking] {b.get('thinking', '')}{RESET}")
        elif kind == "text" and b.get("text"):
            color = GREEN if role == "assistant" else ""
            print(f"{color}[{role}] {b['text']}{RESET}")
        elif kind == "tool_use":
            print(f"{CYAN}[tool] {b.get('name', '')} {json.dumps(b.get('input'), ensure_ascii=False)}{RESET}")
        elif kind == "tool_result":
            out = b.get("content")
            if isinstance(out, list):
                out = "\n".join(str(x.get("text", x)) for x in out)
            out = str(out or "")
            more = f" ... ({len(out) - MAX_RESULT} more characters)" if len(out) > MAX_RESULT else ""
            print(f"{YELLOW}[result] {out[:MAX_RESULT]}{more}{RESET}")
    print()


def header(folder):
    m = meta(folder)
    print(f"== {folder.name}  {m.get('status', '')}  {m.get('provider', '')}/{m.get('model', '')}  {m.get('started_at', '')}")
    print(f"   {m.get('cwd', '')}\n")


def follow(folder, from_start):
    header(folder)
    seen = 0 if from_start else len(messages(folder) or [])
    while True:
        msgs = messages(folder)
        if msgs is not None:
            if len(msgs) < seen:  # Cline compacted the history; carry on from the new end
                seen = len(msgs)
            for m in msgs[seen:]:
                show(m)
            seen = len(msgs)
        newest = sessions()[0]
        if newest != folder:  # the bot started the next task
            folder, seen = newest, 0
            header(folder)
        time.sleep(2)


def main():
    if sys.platform == "win32":
        import os
        os.system("")  # turn on ANSI colors in the Windows console
    sys.stdout.reconfigure(errors="replace")
    if not SESSIONS.exists():
        sys.exit(f"No Cline sessions found in {SESSIONS}")
    args = sys.argv[1:]
    if "--list" in args:
        for f in sessions()[:15]:
            m = meta(f)
            print(f"{f.name}  {m.get('status', ''):10} {m.get('model', '')}  {m.get('started_at', '')}")
        return
    ids = [a for a in args if not a.startswith("--")]
    if ids:
        folder = SESSIONS / ids[0]
        header(folder)
        for m in messages(folder) or []:
            show(m)
        return
    try:
        follow(sessions()[0], from_start="--all" in args)
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
