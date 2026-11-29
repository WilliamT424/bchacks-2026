// Small fetch wrapper for the free NHTSA APIs: timeout, JSON, typed failure.
import "server-only";

export class LookupUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LookupUnavailableError";
  }
}

export async function fetchJson(url: string, timeoutMs = 8000): Promise<unknown> {
  let host: string;
  try {
    host = new URL(url).host;
  } catch {
    throw new LookupUnavailableError(`Invalid URL: ${url}`);
  }
  let res: Response;
  try {
    res = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(timeoutMs) });
  } catch (err) {
    throw new LookupUnavailableError(`Request to ${host} failed: ${(err as Error).message}`);
  }
  if (!res.ok) throw new LookupUnavailableError(`${host} answered HTTP ${res.status}`);
  try {
    return await res.json();
  } catch {
    throw new LookupUnavailableError(`${host} returned invalid JSON`);
  }
}
