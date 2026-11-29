# Add Playwright test for the hero demo flow

## Why
Milestone M8 of PLAN.md. Read only these parts of it: §20.5 (test 1), §20.2.

## What to change
playwright.config.ts and `npm run test:e2e` already exist (tests in tests/e2e, files named *.e2e.ts). Add the hero test:
demo car → scan → findings → Sign report → open the verify link → Verified; then the edited copy → Changed.
Add an axe check and screenshots to artifacts/screenshots for the README and Devpost.

## Done when
npm run test:e2e passes in mock mode.
