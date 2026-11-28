"""The quality gate. A task is merged only if this script exits with code 0."""
import json
import subprocess
import sys
from pathlib import Path


def run(command):
    if subprocess.run(command, shell=True).returncode:
        sys.exit(f"check failed: {command}")


package = Path("package.json")
if not package.exists():
    # Passes on the empty starting repo, but a task's changes must include the scaffold.
    staged = subprocess.run(["git", "diff", "--cached", "--name-only"],
                            capture_output=True, text=True, check=True).stdout.strip()
    if staged:
        sys.exit("check failed: package.json does not exist yet. The scaffold task must come first.")
    sys.exit(0)

# Stops an agent from passing the gate by hollowing out the check script.
script = json.loads(package.read_text(encoding="utf-8")).get("scripts", {}).get("check", "")
if not all(word in script for word in ("typecheck", "lint", "test")):
    sys.exit('check failed: the "check" script must run typecheck, lint and test (PLAN.md §20.2)')

run("npm install --no-audit --no-fund")
run("npm run check")
run("npm run build")
