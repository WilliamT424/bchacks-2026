// Browser calls to /api, with every failure turned into one error type (docs/api.md).

export class ApiFailure extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly action: string | null,
  ) {
    super(message);
    this.name = "ApiFailure";
  }
}

export async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      cache: "no-store",
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiFailure("Can't reach the server.", "offline", "Check the connection and try again.");
  }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiFailure(
      data?.error?.message ?? "Something went wrong.",
      data?.error?.code ?? "internal_error",
      data?.error?.action ?? null,
    );
  }
  return data as T;
}

export function asFailure(err: unknown): ApiFailure {
  if (err instanceof ApiFailure) return err;
  return new ApiFailure("Something went wrong.", "internal_error", null);
}
