# Scaffold Next.js, TypeScript and test tooling

## Why
Milestone M0 of PLAN.md. Read only these parts of it: §7.2, §7.3, §19, §20.2.

## What to change
Write package.json and config files by hand (create-next-app refuses a non-empty folder). Next.js App Router, TypeScript strict, Tailwind, ESLint, Vitest. Add tests/setup.ts that blocks network calls, one smoke test, a placeholder home page and .env.example.

## Done when
npm run check and npm run build pass. Scripts typecheck, lint, test and check exist.

## Result
The first attempt failed lint. Fixed by hand on `task/0000-010_plan_scaffold-next-js-typescript-and-test-tooling_104611` and merged into `overnight`.
