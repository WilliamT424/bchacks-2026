# Add unit tests for DTC decoder invalid input handling

## Why
Safety rules prohibit invented part numbers or data. The DTC decoder must gracefully handle malformed inputs (truncated codes, non-hex chars) without crashing or hallucinating repairs. This aligns with Priority 3 (Missing tests for parsers/decoders) and ensures robustness against bad OBD responses during the demo flow.
## What to change
Extend `tests/unit/rules/dtc.test.ts` to include cases where input codes are truncated, contain invalid characters, or map to unknown manufacturers. Assert that these inputs result in safe fallback messages (e.g., "Unknown Code") instead of errors or fake data.
## Done when
The test suite runs successfully with the new failing tests added, and assertions verify no crashes or hallucinated data on invalid input.
