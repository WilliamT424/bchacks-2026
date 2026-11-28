# Fix ESLint patch module resolution error on Windows

## Why
The failed scaffold task shows `eslint-patch` module loader crashing, preventing `npm run check`. This blocks development and demo prep. A smaller fix than full scaffolding will unblock the team while respecting that we must not repeat queued/failed work patterns.

## What to change
In `package.json`, add `"resolutions"` field pointing `@rushstack/eslint-patch` to a specific known-good version (2.7.0). Remove any postinstall scripts or eslint-patch dependencies if present. Test by running `npm run check` after reinstalling node_modules.

## Done when
`npm run check` completes without errors, and `npm start` starts the dev server successfully on Windows.
