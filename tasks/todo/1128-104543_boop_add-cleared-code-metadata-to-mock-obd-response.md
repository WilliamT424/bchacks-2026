# Add Cleared Code Metadata to Mock OBD Response

## Why
The demo explicitly requires showing a red flag for "codes cleared 9 miles ago". If the mock data doesn't include this specific timestamp/flag, the `build-diagnosis-screen` task will fail to render the required warning. Ensuring the source data is correct now prevents downstream UI bugs during the hackathon.

## What to change
Update the mock OBD-II response file (e.g., `src/mocks/oob.ts` or similar) to include a `clearedCodesTimestamp` field set 9 miles ago relative to current time, matching the specific red-flag rule logic described in PLAN.md §11. Ensure the data structure aligns with what the diagnosis parser expects.

## Done when
Local scan triggers return mock JSON containing `clearedCodesTimestamp`, and running the local dev server shows this metadata available for parsing without errors.
