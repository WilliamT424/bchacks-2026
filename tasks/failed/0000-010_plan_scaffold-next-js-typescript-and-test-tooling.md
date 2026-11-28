# Scaffold Next.js, TypeScript and test tooling

## Why
Milestone M0 of PLAN.md. Read only these parts of it: §7.2, §7.3, §19, §20.2.

## What to change
Write package.json and config files by hand (create-next-app refuses a non-empty folder). Next.js App Router, TypeScript strict, Tailwind, ESLint, Vitest. Add tests/setup.ts that blocks network calls, one smoke test, a placeholder home page and .env.example.

## Done when
npm run check and npm run build pass. Scripts typecheck, lint, test and check exist.

## Result
Code is on `task/0000-010_plan_scaffold-next-js-typescript-and-test-tooling_104611`.

```

up to date in 474ms

> trade-in-truth@0.1.0 check
> npm run typecheck && npm run lint && npm run test


> trade-in-truth@0.1.0 typecheck
> tsc --noEmit


> trade-in-truth@0.1.0 lint
> eslint src tests --max-warnings=0


Oops! Something went wrong! :(

ESLint: 9.39.5

Error: Failed to patch ESLint because the calling module was not recognized.
If you are using a newer ESLint version that may be unsupported, please create a GitHub issue:
https://github.com/microsoft/rushstack/issues
    at Object.<anonymous> (C:\Users\Rainbow\Desktop\BCHacks 26\bchacks-2026\node_modules\@rushstack\eslint-patch\lib-commonjs\_patch-base.js:244:19)
    at Module._compile (node:internal/modules/cjs/loader:1812:14)
    at Object..js (node:internal/modules/cjs/loader:1943:10)
    at Module.load (node:internal/modules/cjs/loader:1533:32)
    at Module._load (node:internal/modules/cjs/loader:1335:12)
    at wrapModuleLoad (node:internal/modules/cjs/loader:255:19)
    at Module.require (node:internal/modules/cjs/loader:1556:12)
    at require (node:internal/modules/helpers:152:16)
    at Object.<anonymous> (C:\Users\Rainbow\Desktop\BCHacks 26\bchacks-2026\node_modules\@rushstack\eslint-patch\lib-commonjs\modern-module-resolution.js:11:23)
    at Module._compile (node:internal/modules/cjs/loader:1812:14)
check failed: npm run check

```
