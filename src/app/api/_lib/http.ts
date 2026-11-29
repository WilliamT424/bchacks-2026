// Shared helpers for route handlers (PLAN.md §18): zod-validated bodies, the { error: { code, message } }
// shape, and the optional APP_PIN gate for dealer routes.
import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod/v4";
import { config } from "@/lib/config";
import { StoredDataError } from "@/lib/db/json";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export const notFound = (what = "Appraisal") => new ApiError(404, "not_found", `${what} not found.`);

export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return Response.json(data, { status, headers: { "cache-control": "no-store", ...headers } });
}

export function errorResponse(status: number, code: string, message: string): Response {
  return json({ error: { code, message } }, status);
}

function toErrorResponse(err: unknown): Response {
  if (err instanceof ApiError) return errorResponse(err.status, err.code, err.message);
  if (err instanceof StoredDataError) {
    console.error(err);
    return errorResponse(500, "stored_data_invalid", "Saved data for this appraisal could not be read.");
  }
  console.error(err);
  return errorResponse(500, "internal_error", "Something went wrong on the server.");
}

type RouteContext<P> = { params: Promise<P> };

// Wraps a handler so thrown ApiErrors (and anything unexpected) become the standard error shape.
export function handler<P extends Record<string, string> = Record<string, never>>(
  fn: (req: Request, params: P) => Promise<Response> | Response,
) {
  // Next.js requires the context argument to be declared non-optional.
  return async (req: Request, ctx: RouteContext<P>): Promise<Response> => {
    try {
      const params = ((await ctx?.params) ?? {}) as P;
      return await fn(req, params);
    } catch (err) {
      return toErrorResponse(err);
    }
  };
}

// Parses and validates a JSON body. With `optional`, an empty body is treated as `{}`.
export async function readJson<T>(req: Request, schema: z.ZodType<T>, opts: { optional?: boolean } = {}): Promise<T> {
  let raw: unknown;
  try {
    const text = await req.text();
    raw = text.trim() === "" && opts.optional ? {} : JSON.parse(text);
  } catch {
    throw new ApiError(400, "invalid_json", "Request body must be valid JSON.");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new ApiError(400, "invalid_request", z.prettifyError(parsed.error));
  return parsed.data;
}

// The public origin as the phone saw it (works behind a tunnel or proxy).
export function publicOrigin(req: Request): string {
  const url = new URL(req.url);
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? url.host;
  const proto = req.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  return `${proto.split(",")[0].trim()}://${host.split(",")[0].trim()}`;
}

export const PIN_COOKIE = "app_pin";

function readCookie(req: Request, name: string): string | null {
  const header = req.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) {
      try {
        return decodeURIComponent(rest.join("="));
      } catch {
        return null;
      }
    }
  }
  return null;
}

function sameSecret(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export function pinEnabled(): boolean {
  return Boolean(config.APP_PIN);
}

export function pinMatches(given: string | null): boolean {
  const pin = config.APP_PIN;
  if (!pin) return true;
  return given !== null && sameSecret(given, pin);
}

// Dealer routes call this first. No-op unless APP_PIN is set.
export function requirePin(req: Request): void {
  if (!pinEnabled()) return;
  const given = req.headers.get("x-app-pin") ?? readCookie(req, PIN_COOKIE);
  if (!pinMatches(given)) throw new ApiError(401, "pin_required", "Enter the app PIN to use dealer pages.");
}
