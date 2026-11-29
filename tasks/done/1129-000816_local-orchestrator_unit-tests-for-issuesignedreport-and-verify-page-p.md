# Unit tests for issueSignedReport and VERIFY_PAGE_PATH
Size: S
## Why
`src/lib/report/issue.ts` exports `VERIFY_PAGE_PATH` and `issueSignedReport`, the core function that builds, signs, and stores a scan report. No test currently covers it (PLAN.md §20). A regression in argument wiring (e.g. `showOffer` dropped, `reportId` not forwarded to `saveSignedReport`) would silently break the verify page.

## Read first
- `src/lib/report/issue.ts` – the module under test (exports above)
- `src/lib/report/payload.ts` – signature of `buildSignedPayload` and the `SignedReportPayload` type
- `src/lib/report/sign.ts` – signature of `signPayload` (returns `{ canonical, signature, kid }`)
- `src/lib/db/ids.ts` – `newShareToken()` return type
- `src/lib/db/signedReports.ts` – `saveSignedReport` parameter shape
- `src/lib/db/appraisals.ts` – `Appraisal` type
- `src/lib/config.ts` – `config.UNITS` shape
- `tests/unit/report/` – confirm the directory exists (create if not); look at an existing test in `tests/unit/` for the Vitest import style and `vi.mock` pattern

## What to change
Create **one new file**: `tests/unit/report/issue.test.ts`

Mock every external dependency with `vi.mock` so the test is fully offline:
- `../../../package.json` → `{ version: "0.0.1-test" }`
- `../../lib/config` → `{ UNITS: { distance: "mi", speed: "mph" } }`
- `../../lib/db/ids` → `newShareToken: vi.fn(() => "tok-abc123")`
- `../../lib/report/payload` → `buildSignedPayload: vi.fn((appraisal, opts) => ({ ...opts, appraisalId: appraisal.id }))`
- `../../lib/report/sign` → `signPayload: vi.fn((p) => ({ canonical: "CANON", signature: "SIG", kid: "kid-1" }))`
- `../../lib/db/signedReports` → `saveSignedReport: vi.fn()`

Write these test cases (use a minimal valid `Appraisal` object literal):

1. **VERIFY_PAGE_PATH** – equals `"/verify"`.
2. **Normal: showOffer true, explicit now** – call with `now: new Date("2025-01-15T10:00:00Z")`, `showOffer: true`. Assert:
   - returned `reportId` is `"tok-abc123"`
   - returned `signature` is `"SIG"`, `kid` is `"kid-1"`
   - `buildSignedPayload` was called with `showOffer: true`, `issuedAt: "2025-01-15T10:00:00.000Z"`, `appVersion: "0.0.1-test"`, `reportId: "tok-abc123"`
   - `saveSignedReport` was called with `{ reportId: "tok-abc123", appraisalId: <id>, canonical: "CANON", signature: "SIG", kid: "kid-1", createdAt: "2025-01-15T10:00:00.000Z" }`
3. **Normal: showOffer false** – same shape, assert `buildSignedPayload` received `showOffer: false`.
4. **Edge: now omitted** – spy on `Date` (or just assert `issuedAt` is a valid ISO-8601 string matching `/^\d{4}-\d{2}-\d{2}T/`). Assert `saveSignedReport` received the same `createdAt` string.
5. **Invalid input: appraisal.id is empty string** – still calls through (the function does not validate); assert no throw and `saveSignedReport` received `appraisalId: ""`.

Do **not** modify `src/lib/report/issue.ts` or any other source file.

## Done when
`npx vitest run tests/unit/report/issue.test.ts` passes (all 5 cases green) and `npm run check` (typecheck + lint + full test suite) exits 0.

## Claimed
By `desktop` at 2026-11-29 00:17.

## Result
Merged from `task/1129-000816_local-orchestrator_unit-tests-for-issuesignedreport-and-verify-page-p_001730` by `desktop`.
