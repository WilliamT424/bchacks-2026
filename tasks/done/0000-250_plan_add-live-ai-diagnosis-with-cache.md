# Add live AI diagnosis with cache

## Why
Milestone M4 of PLAN.md. Read only these parts of it: §13.1-13.5.

## What to change
Add ai/client.ts, diagnose.ts and the system prompt with one repair retry, timeout and ai_cache. Mock mode stays the default.

## Done when
Tests with a stubbed client cover success, repair, failure and cache hit.

## Result
Done by hand on branch backend/person4, merged into claude/hackathon-frontend-setup-4tr7zv (17d0757).
