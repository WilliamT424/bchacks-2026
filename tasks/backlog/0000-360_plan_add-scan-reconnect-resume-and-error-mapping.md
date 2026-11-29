# Add scan reconnect, resume and error mapping

## Why
Milestone M8 of PLAN.md. Read only these parts of it: §6 (error branches), §8.2, §8.10.

## What to change
In lib/scan, map every scan error to a code and a neutral user message, add reconnect and resume after a
drop, and accept a manually typed VIN. No screens: the frontend developer builds the error UI.

## Done when
no-connect and drop-mid-scan demo cars produce the mapped errors and drop-mid-scan resumes in tests.
