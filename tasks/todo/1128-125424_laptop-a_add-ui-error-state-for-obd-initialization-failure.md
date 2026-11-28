# Add UI Error State for OBD Initialization Failure

## Why
Recent CI failure shows `src/lib/config` throws when importing with missing env vars (e.g., AI_MODE). Priority 4 requires "Missing loading, empty and error states". Since `add-obd-command-guard-and-typed-errors` failed, the OBD layer is unstable. The demo must show a clear "Connection Error" state rather than crashing if config or transport fails to init (Safety Rules §5).

## What to change
Create `src/components/ui/obd-error-card.tsx`. Update Scan page (`scan/page.tsx`) to catch initialization errors from OBD layer and render this component. Ensure it uses neutral wording per Safety rules (§5) and Accessibility requirements (§16).

## Done when
Component renders on config/init failure; Tests cover error state rendering with mocked env vars (Vitest); `npm run check` passes without config import crashes in dev/test context.
