// VIN from mode 09 PID 02, plus format and check-digit validation (PLAN.md §8.9).
// The signed report ties a scan to the VIN the car's own computer reports, so this is read, not typed, when possible.
// Pure TypeScript.

const VIN_CHARS = /^[A-HJ-NPR-Z0-9]{17}$/;

const TRANSLITERATION: Readonly<Record<string, number>> = {
  A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8,
  J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9,
  S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9,
};
const WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];

/** Upper-case and strip spaces and dashes, for a VIN a person typed or pasted. */
export function normalizeVin(input: string): string {
  return input.replace(/[\s-]+/g, "").toUpperCase();
}

/** 17 characters from the VIN alphabet (no I, O or Q). */
export function isValidVinFormat(vin: string): boolean {
  return VIN_CHARS.test(vin);
}

/** The North American check digit (position 9) the other 16 characters imply. Assumes a valid format. */
export function computeCheckDigit(vin: string): string {
  if (!isValidVinFormat(vin)) {
    throw new RangeError(
      `computeCheckDigit: expected 17 chars from the VIN alphabet (no I, O, Q); got "${vin}"`,
    );
  }
  let sum = 0;
  for (let i = 0; i < 17; i++) {
    const ch = vin[i];
    const value = /[0-9]/.test(ch) ? Number(ch) : TRANSLITERATION[ch];
    sum += value * WEIGHTS[i];
  }
  const remainder = sum % 11;
  return remainder === 10 ? "X" : String(remainder);
}

/**
 * Whether position 9 matches. A mismatch is flagged, never rejected: many non-North-American VINs don't use a check
 * digit (§8.9). Returns false for a VIN with an invalid format.
 */
export function isCheckDigitValid(vin: string): boolean {
  return isValidVinFormat(vin) && computeCheckDigit(vin) === vin[8];
}

/**
 * The VIN in a reassembled `49 02 …` payload. Usually `49 02 01` then 17 ASCII bytes, but some cars pad with
 * zero bytes or leave out the item count, so this keeps the letters and digits and takes the last 17.
 * Letters a VIN can't contain (I, O, Q) are kept so `isValidVinFormat` can flag them. Returns null when there
 * aren't 17.
 */
export function decodeVinPayload(payload: ArrayLike<number>): string | null {
  if (payload.length < 3 || payload[0] !== 0x49 || payload[1] !== 0x02) return null;
  let text = "";
  for (let i = 2; i < payload.length; i++) {
    const ch = String.fromCharCode(payload[i]);
    if (/[A-Za-z0-9]/.test(ch)) text += ch.toUpperCase();
  }
  // The item-count byte (0x01) and zero padding aren't letters or digits, so they never reach `text`.
  return text.length >= 17 ? text.slice(-17) : null;
}
