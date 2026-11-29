# Add Error Handling for DTC Byte Decoding

## Why
Previous DTC/monitor decoder tasks failed due to missing monitor decoder and invented costs (§8.7, §5.2). Need proper fallback logic for invalid byte sequences before integration into scan orchestrator.

## What to change
Add `src/lib/obd/dtc-decoder-error.ts` with typed error class for malformed PIDs (e.g., wrong length hero bytes), fallback decoder that logs but doesn't crash on unknown monitor status, and unit tests covering §8.7 examples plus edge cases: null bytes, non-ISO hex strings, out-of-range PID values. Mock all OBD responses in tests to avoid network calls.

## Done when
Vitest runs pass for `dtc-decoder-error.ts` with 100% coverage on error branches; Orchestrator can import decoder without crashing on invalid inputs from failed task "add-trouble-code-and-monitor-decoders".
