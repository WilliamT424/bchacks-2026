# Add Config Validation Function

## Why
A smaller version of the failed task 'add-config-units-and-money-helpers'. The build check fails because `src/lib/config` imports throw unexpectedly in tests (seen in smoke.test.ts). This blocks all subsequent UI/test tasks queued. Fixing core validation unblocks the demo flow without needing full units/money logic yet.
## What to change
Create `src/lib/config.ts`. Add strict check for `process.env.AI_MODE` that throws if missing/invalid. Ensure no network calls or secrets are read here. Remove complex unit helpers from this scope; focus only on config loading/error states. Keep file under 20 lines.
## Done when
`npm run check` passes without import errors in tests; demo can start and imports `config` successfully with valid env.
