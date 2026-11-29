// IDs (PLAN.md §17.2): ULID-style sortable appraisal ids and 128-bit share tokens.
import "server-only";
import { randomBytes } from "node:crypto";

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

// 26 chars: 10 chars of millisecond timestamp, then 16 chars (80 bits) of randomness.
export function newAppraisalId(now: number = Date.now()): string {
  let time = "";
  let t = now;
  for (let i = 0; i < 10; i++) {
    time = CROCKFORD[t % 32] + time;
    t = Math.floor(t / 32);
  }
  const bytes = randomBytes(16);
  let rand = "";
  for (let i = 0; i < 16; i++) rand += CROCKFORD[bytes[i] % 32];
  return time + rand;
}

// 22-char base64url string from 16 random bytes.
export function newShareToken(): string {
  return randomBytes(16).toString("base64url");
}
