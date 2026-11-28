# Add config, units and money helpers

## Why
Milestone M0 of PLAN.md. Read only these parts of it: §19, §11 (units note), §15.4 (rounding).

## What to change
Add src/lib/config.ts (zod, fails fast), units.ts and money.ts (integer cents).

## Done when
Unit tests pass, including 15 km shown as 9 miles.

## Result
Code is on `task/0000-030_plan_add-config-units-and-money-helpers_121150`.

```
ude-sonnet-5-5",[39m
[31m+     "AI_MODEL_EXTRACT": "claude-haiku-5-5",[39m
[31m+     "AI_MODEL_PARTS": "claude-sonnet-5-5",[39m
[31m+     "CLEARED_KM_THRESHOLD": 160,[39m
[31m+     "CURRENCY": "USD",[39m
[31m+     "DATABASE_PATH": "./data/app.db",[39m
[31m+     "DEMO_DEFAULT_SCENARIO": "cleared-jetta",[39m
[31m+     "DIAG_HOURS_PER_UNCONFIRMED": 0.5,[39m
[31m+     "EBAY_MARKETPLACE": "EBAY_US",[39m
[31m+     "LABOR_RATE": 150,[39m
[31m+     "NET_MODE": "mock",[39m
[31m+     "PARTS_MAX_NEEDS_PER_APPRAISAL": 8,[39m
[31m+     "PARTS_MAX_SEARCHES_PER_NEED": 4,[39m
[31m+     "REGION": "US",[39m
[31m+     "SHARE_TTL_DAYS": 30,[39m
[31m+     "SHOP_SUPPLIES_PCT": 5,[39m
[31m+     "UNCERTAINTY_RESERVE": 300,[39m
[31m+     "UNITS": "imperial",[39m
[31m+   },[39m
[31m+ }[39m

[36m [2m❯[22m tests/unit/config.test.ts:[2m25:49[22m[39m
    [90m 23| [39m    [35mtry[39m {
    [90m 24| [39m      [90m// Re-import to trigger re-parse (module cache cleared by vitest)[39m
    [90m 25| [39m      [34mexpect[39m(() [33m=>[39m [35mimport[39m([32m"../../src/lib/config"[39m))[33m.[39mrejects[33m.[39m[34mtoThrow[39m([32m"In[39m…
    [90m   | [39m                                                [31m^[39m
    [90m 26| [39m    } [35mfinally[39m {
    [90m 27| [39m      process[33m.[39menv[33m.[39m[33mAI_MODE[39m [33m=[39m original[33m;[39m

[31m[2m⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯[1/1]⎯[22m[39m

check failed: npm run check

```
