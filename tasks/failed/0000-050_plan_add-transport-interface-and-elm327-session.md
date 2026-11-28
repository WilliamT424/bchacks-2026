# Add transport interface and ELM327 session

## Why
Milestone M1 of PLAN.md. Read only these parts of it: §8.1, §8.2, §8.4, §8.10.

## What to change
Add transport.ts and elm327.ts: serial queue, prompt framing, init sequence, timeouts and retries. Every send goes through the guard.

## Done when
Tests with a fake transport cover fragmented responses, timeouts and a forbidden command.

## Result
No branch.

```
the agent changed no files
```
