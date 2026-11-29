// Small fetch wrapper for the free NHTSA APIs: timeout, JSON, typed failure.
import "server-only";

export class LookupUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LookupUnavailableError";
  }
}

export async function fetchJson(url: string, timeoutMs = 8000): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(timeoutMs) });
  } catch (err) {
    throw new LookupUnavailableError(`Request to ${new URL(url).host} failed: ${(err as Error).message}`);
  }
  if (!res.ok) throw new LookupUnavailableError(`${new URL(url).host} answered HTTP ${res.status}`);
  try {
    return await res.json();
  } catch {
    throw new LookupUnavailableError(`${new URL(url).host} returned invalid JSON`);
  }
}
