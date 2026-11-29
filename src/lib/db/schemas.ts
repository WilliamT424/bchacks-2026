// zod schemas for JSON columns that have no other home in the backend (PLAN.md §17.1).
import "server-only";

// Red flags (stored in appraisals.redflags_json) are defined with the rules engine, so the browser can
// import the same type from src/lib/rules/types.ts.
export { RedFlagListSchema, RedFlagSchema, type RedFlag } from "../rules/types";
