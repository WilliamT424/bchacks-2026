// JSON column codec (PLAN.md §17.1): every blob is validated with zod on write and on read, and is
// wrapped as { schemaVersion, data }.
import "server-only";
import { z } from "zod/v4";

export const JSON_SCHEMA_VERSION = 1;

const EnvelopeSchema = z.object({ schemaVersion: z.literal(JSON_SCHEMA_VERSION), data: z.unknown() });

export class StoredDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StoredDataError";
  }
}

// Throws (zod error) if the value doesn't match: invalid data is never written.
export function encodeJson<T>(schema: z.ZodType<T>, value: T): string {
  const data = schema.parse(value);
  return JSON.stringify({ schemaVersion: JSON_SCHEMA_VERSION, data });
}

// Returns null for NULL columns. Throws StoredDataError if the stored blob doesn't validate.
export function decodeJson<T>(schema: z.ZodType<T>, text: string | null, label: string): T | null {
  if (text === null) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new StoredDataError(`${label}: stored JSON is not parseable`);
  }
  const envelope = EnvelopeSchema.safeParse(raw);
  if (!envelope.success) throw new StoredDataError(`${label}: missing or unknown schemaVersion`);
  const parsed = schema.safeParse(envelope.data.data);
  if (!parsed.success) throw new StoredDataError(`${label}: ${z.prettifyError(parsed.error)}`);
  return parsed.data;
}

// Like decodeJson, but a stale or corrupt blob reads as null (with a warning) so one bad row
// can't break a whole list or page.
export function decodeJsonLenient<T>(schema: z.ZodType<T>, text: string | null, label: string): T | null {
  try {
    return decodeJson(schema, text, label);
  } catch (err) {
    if (!(err instanceof StoredDataError)) throw err;
    console.warn(`[db] ignoring invalid stored data. ${err.message}`);
    return null;
  }
}
