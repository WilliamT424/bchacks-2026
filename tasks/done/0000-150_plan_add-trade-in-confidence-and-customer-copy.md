# Add trade-in confidence and customer copy

## Why
Milestone M2 of PLAN.md. Read only these parts of it: §11 (confidence), §16.7.

## What to change
Add confidence.ts and copy.ts.

## Done when
Tests include the banned-words check.

## Result
Built by hand on branch backend/handoff: src/lib/rules/confidence.ts and src/lib/rules/copy.ts (with
plain.ts and format.ts). Tests: tests/unit/rules/confidence.test.ts and tests/unit/rules/copy.test.ts
(banned-words check over the copy files, fixtures and generated text).
