# Add transport interface and ELM327 session

## Why
Milestone M1 of PLAN.md. Read only these parts of it: §8.1, §8.2, §8.4, §8.10.

## What to change
Add transport.ts and elm327.ts: serial queue, prompt framing, init sequence, timeouts and retries. Every send goes through the guard.

## Done when
Tests with a fake transport cover fragmented responses, timeouts and a forbidden command.


## Result
Code is on `task/0000-050_plan_add-transport-interface-and-elm327-session_145620`.

```

up to date in 510ms

> trade-in-truth@0.1.0 check
> npm run typecheck && npm run lint && npm run test


> trade-in-truth@0.1.0 typecheck
> tsc --noEmit

tests/unit/obd/session.test.ts(247,1): error TS1128: Declaration or statement expected.
tests/unit/obd/session.test.ts(247,2): error TS1128: Declaration or statement expected.
check failed: npm run check

```
