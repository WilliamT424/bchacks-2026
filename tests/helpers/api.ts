// Helpers for calling Next.js route handlers directly in integration tests.

export function request(
  method: string,
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
): Request {
  const init: RequestInit = { method, headers: { ...headers } };
  if (body !== undefined) {
    init.body = typeof body === "string" ? body : JSON.stringify(body);
    (init.headers as Record<string, string>)["content-type"] = "application/json";
  }
  return new Request(`http://localhost:3000${path}`, init);
}

export function ctx<P extends Record<string, string>>(params: P): { params: Promise<P> } {
  return { params: Promise.resolve(params) };
}

export async function readBody<T = unknown>(res: Response): Promise<T> {
  return (await res.json()) as T;
}

// Context for routes without dynamic segments.
export const noParams = { params: Promise.resolve({}) };
