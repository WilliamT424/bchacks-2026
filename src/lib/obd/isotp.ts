// ISO-TP (ISO 15765-2) frames as an ELM327 prints them with headers on (PLAN.md §8.5).
//
// One line is one CAN frame: a header (11-bit `7E8`, or 29-bit `18 DA F1 10`), then the PCI byte and data.
// A long answer (a VIN, many trouble codes) arrives as a first frame plus numbered consecutive frames,
// and several ECUs can answer the same request, so frames are reassembled per header.
// Pure TypeScript: no DOM, no Node APIs.

import { MalformedResponseError } from "./errors";

export interface CanFrame {
  /** `7E8` for 11-bit headers, `18DAF110` for 29-bit ones. */
  header: string;
  /** PCI byte first, then data, including any padding. */
  bytes: number[];
}

const HEX = /^[0-9A-F]+$/;

/**
 * Parse one frame line, with spaces on (`7E8 06 41 00 BE 3F A8 13`) or off (`7E806410100BE3FA813`).
 * The header size is detected from the text: with spaces, an 11-bit header is one 3-character token and a
 * 29-bit header is four 2-character tokens; without spaces, 11-bit lines have an odd length and 29-bit lines an even one.
 */
export function parseFrameLine(line: string): CanFrame {
  const text = line.trim().toUpperCase();
  let header: string;
  let data: string;
  if (/\s/.test(text)) {
    const tokens = text.split(/\s+/);
    if (tokens[0].length === 3) {
      header = tokens[0];
      data = tokens.slice(1).join("");
    } else if (tokens[0].length === 2 && tokens.length > 4 && tokens.slice(0, 4).every((t) => t.length === 2)) {
      header = tokens.slice(0, 4).join("");
      data = tokens.slice(4).join("");
    } else {
      throw new MalformedResponseError(`Unrecognised frame header in "${line}"`);
    }
  } else if (text.length % 2 === 1) {
    header = text.slice(0, 3);
    data = text.slice(3);
  } else {
    header = text.slice(0, 8);
    data = text.slice(8);
  }
  if (!HEX.test(header) || !HEX.test(data) || data.length % 2 !== 0) {
    throw new MalformedResponseError(`Not a hex frame: "${line}"`);
  }
  const bytes: number[] = [];
  for (let i = 0; i < data.length; i += 2) bytes.push(parseInt(data.slice(i, i + 2), 16));
  return { header, bytes };
}

interface Pending {
  length: number;
  bytes: number[];
  nextSeq: number;
}

/**
 * Reassemble frames into one payload per ECU header, truncated to the declared length (the rest is padding).
 * The map keeps the order in which ECUs first answered. A module whose frames are broken — a consecutive
 * frame out of order, or one without a first frame, a message that ends early — is dropped from the result,
 * so the other modules' good answers survive. The function only throws `MalformedResponseError` when no
 * module gave a complete answer. `onDropped` is told each dropped module's header, so the loss can be recorded.
 */
export function reassemble(frames: readonly CanFrame[], onDropped?: (header: string) => void): Map<string, Uint8Array> {
  const order: string[] = [];
  const done = new Map<string, Uint8Array>();
  const pending = new Map<string, Pending>();
  const broken = new Map<string, MalformedResponseError>();

  /** Mark one module's answer as broken: store its error and drop it from the in-flight and completed sets. */
  const fail = (header: string, message: string) => {
    broken.set(header, new MalformedResponseError(message));
    pending.delete(header);
    done.delete(header);
  };

  for (const { header, bytes } of frames) {
    if (!order.includes(header)) order.push(header);
    if (broken.has(header)) continue;
    const pci = bytes[0] ?? -1;
    const type = pci >> 4;
    if (type === 0) {
      const length = pci & 0x0f;
      if (length === 0 || bytes.length - 1 < length) {
        fail(header, `Single frame from ${header} is shorter than its declared ${length} bytes`);
        continue;
      }
      done.set(header, Uint8Array.from(bytes.slice(1, 1 + length)));
    } else if (type === 1) {
      if (bytes.length < 2) {
        fail(header, `First frame from ${header} has no length byte`);
        continue;
      }
      pending.set(header, { length: ((pci & 0x0f) << 8) | bytes[1], bytes: bytes.slice(2), nextSeq: 1 });
    } else if (type === 2) {
      const message = pending.get(header);
      if (!message) {
        fail(header, `Consecutive frame from ${header} without a first frame`);
        continue;
      }
      const seq = pci & 0x0f;
      if (seq !== message.nextSeq) {
        fail(header, `Frame out of order from ${header}: expected ${message.nextSeq}, got ${seq}`);
        continue;
      }
      message.nextSeq = (message.nextSeq + 1) & 0x0f;
      message.bytes.push(...bytes.slice(1));
    } else if (type !== 3) {
      // Type 3 is flow control, which the adapter handles itself. Anything else isn't ISO-TP.
      fail(header, `Unknown frame type ${type} from ${header}`);
    }
  }

  for (const [header, message] of pending) {
    if (message.bytes.length < message.length) {
      fail(header, `Message from ${header} ended early: ${message.bytes.length} of ${message.length} bytes`);
      continue;
    }
    done.set(header, Uint8Array.from(message.bytes.slice(0, message.length)));
  }

  const result = new Map<string, Uint8Array>();
  for (const header of order) {
    const payload = done.get(header);
    if (payload) result.set(header, payload);
  }
  if (result.size === 0 && broken.size > 0) throw broken.values().next().value;
  for (const header of broken.keys()) onDropped?.(header);
  return result;
}
