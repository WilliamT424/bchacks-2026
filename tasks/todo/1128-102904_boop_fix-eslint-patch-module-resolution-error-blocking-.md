# Fix eslint-patch module resolution error blocking typecheck

## Why
The failed scaffold task broke npm run check, preventing any development progress. The eslint-patch module resolution error on window is a specific Node.js version compatibility issue. Without fixing this, no other queued work can be completed or tested properly. This addresses Priority #2 (smaller versions of failed tasks) and enables the demo flow testing that's critical for hackathon success.
## What to change
Remove @rushstack/eslint-patch dependency from package.json; it's causing window undefined in Node environment. Use standard eslint config compatible with Next.js instead. Update .eslintrc or next.config.ts to bypass the patched module resolution that conflicts with Vite/Webpack bundlers on Windows. Verify npm run check passes without errors after removal.
## Done when
- eslint-patch removed from dependencies
- npm run check completes successfully
- No console errors about window undefined in Node
