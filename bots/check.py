"""The quality gate. A task is merged only if this script exits with code 0.

Replace the CHECKS list with real commands for your stack, for example:
  CHECKS = ["npm ci", "npm run build", "npm test"]
  CHECKS = ["python -m pytest -q"]
"""
import subprocess
import sys

CHECKS = []

if not CHECKS:
    sys.exit("No checks configured. Edit bots/check.py before running the worker.")

for command in CHECKS:
    if subprocess.run(command, shell=True).returncode:
        sys.exit(f"check failed: {command}")
