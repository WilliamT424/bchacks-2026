// OBD command allowlist (PLAN.md §8.3).
//
// Read-only is enforced in code: ONLY the commands below may ever be handed
// to a transport. Anything else — including mode `04` (clear DTCs) — throws
// `ForbiddenCommandError` before bytes leave the app (PLAN.md §5.1).
//
// Pure function, no I/O: matching trims and lowercases the input (the spec
// says "match case-insensitively after trimming") and tests each anchored
// pattern. Anchored `$` ends also mean a prefix like `04` can never slip
// through a longer pattern, and `ATDP` vs `ATDPN` stay distinct.

import { ForbiddenCommandError } from "./errors";

const ALLOWLIST: readonly RegExp[] = [
  // AT commands
  /^atz$/,
  /^ate0$/,
  /^atl0$/,
  /^ats1$/,
  /^ats0$/,
  /^ath1$/,
  /^ath0$/,
  /^atsp0$/,
  /^atat1$/,
  /^atat2$/,
  /^atdpn$/,
  /^atdp$/,
  /^atrv$/,
  /^ati$/,
  /^at@1$/,
  /^atcaf1$/,
  /^atst[0-9a-f]{2}$/,
  // Mode 01: current data, single PID only
  /^01[0-9a-f]{2}$/,
  // Mode 02: freeze frame #0
  /^02[0-9a-f]{2}00$/,
  // Mode 03: stored DTCs
  /^03$/,
  // Mode 07: pending DTCs
  /^07$/,
  // Mode 0A: permanent DTCs
  /^0a$/,
  // Mode 09: supported info (00) / VIN (02) / ECU name (0A)
  /^09(00|02|0a)$/,
];

function normalize(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isAllowedCommand(raw: string): boolean {
  const command = normalize(raw);
  if (command.length === 0) return false;
  return ALLOWLIST.some((pattern) => pattern.test(command));
}

export function assertAllowedCommand(raw: string): void {
  if (!isAllowedCommand(raw)) {
    throw new ForbiddenCommandError(`Refused to send non-allowlisted OBD command: ${JSON.stringify(raw)}`);
  }
}