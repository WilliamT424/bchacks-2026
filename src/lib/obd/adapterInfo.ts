// The adapter's answers to ATZ, ATDPN and ATRV (PLAN.md §8.4). Pure TypeScript.

export type ProtocolInfo = {
  id: string;
  /** The adapter picked the protocol itself (ATSP0). */
  auto: boolean;
  label: string;
  /** ISO 15765-4 CAN (6–9): the only protocols the parser handles in P0. */
  supported: boolean;
  headerBits: 11 | 29 | null;
};

const PROTOCOL_LABELS: Readonly<Record<string, string>> = {
  "1": "SAE J1850 PWM (41.6 kbaud)",
  "2": "SAE J1850 VPW (10.4 kbaud)",
  "3": "ISO 9141-2 (5 baud init)",
  "4": "ISO 14230-4 KWP (5 baud init)",
  "5": "ISO 14230-4 KWP (fast init)",
  "6": "ISO 15765-4 CAN (11 bit ID, 500 kbaud)",
  "7": "ISO 15765-4 CAN (29 bit ID, 500 kbaud)",
  "8": "ISO 15765-4 CAN (11 bit ID, 250 kbaud)",
  "9": "ISO 15765-4 CAN (29 bit ID, 250 kbaud)",
  A: "SAE J1939 CAN (29 bit ID, 250 kbaud)",
  B: "USER1 CAN (11 bit ID, 125 kbaud)",
  C: "USER2 CAN (11 bit ID, 50 kbaud)",
};

/** The version banner from `ATZ` or `ATI`, e.g. `ELM327 v1.5`, or null if there is none. */
export function parseElmVersion(raw: string): string | null {
  const match = /ELM327(?:\s+v\d+(?:\.\d+)*)?/i.exec(raw);
  return match ? match[0] : null;
}

/**
 * The `ATDPN` answer: `A6` means "chosen automatically, protocol 6". A single `A` is protocol A (J1939).
 * Returns null for anything else.
 */
export function parseProtocol(raw: string): ProtocolInfo | null {
  const text = raw.trim().toUpperCase();
  const auto = text.length === 2 && text[0] === "A";
  const id = auto ? text.slice(1) : text;
  const label = id.length === 1 ? PROTOCOL_LABELS[id] : undefined;
  if (!label) return null;
  const supported = ["6", "7", "8", "9"].includes(id);
  const headerBits = !supported ? null : id === "6" || id === "8" ? 11 : 29;
  return { id, auto, label, supported, headerBits };
}

/** The `ATRV` answer (`14.1V`) as volts, or null. */
export function parseVoltage(raw: string): number | null {
  const match = /^(\d{1,2}(?:\.\d+)?)\s*V$/i.exec(raw.trim());
  return match ? Number(match[1]) : null;
}
