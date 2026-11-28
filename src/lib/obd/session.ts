import { OBDAbortedError, OBDTimeoutError, OBDTransportError } from "./errors";
import type {
  CreateSessionOptions,
  OBDCommand,
  OBDResponse,
  OBDSession,
  OBDTransport,
} from "./types";
import { DEFAULT_COMMAND_TIMEOUT_MS } from "./types";

interface PendingCommand {
  command: OBDCommand;
  /** Set once the command starts running against the transport. */
  controller: AbortController | null;
  timer: ReturnType<typeof setTimeout> | null;
  settled: boolean;
  resolve: (response: OBDResponse) => void;
  reject: (error: Error) => void;
}

type Outcome = { ok: true; response: OBDResponse } | { ok: false; error: Error };

/**
 * Wrap a transport in a session that serializes commands, times each one out,
 * and can abort everything on close.
 *
 * - Commands run strictly one at a time, in the order they were queued.
 * - Each command gets its own `timeoutMs` budget; expiry rejects with
 *   {@link OBDTimeoutError} and signals the transport to stop waiting. The
 *   session stays usable after a timeout (a late response is ignored).
 * - `close()` is idempotent: it aborts any in-flight command, rejects queued
 *   commands with {@link OBDAbortedError}, and closes the underlying transport.
 */
export function createSession(
  transport: OBDTransport,
  options?: CreateSessionOptions,
): OBDSession {
  const timeoutMs = options?.timeoutMs ?? DEFAULT_COMMAND_TIMEOUT_MS;

  let queue: PendingCommand[] = [];
  let inFlight: PendingCommand | null = null;
  let closed = false;

  function settle(pending: PendingCommand, outcome: Outcome): void {
    if (pending.settled) return;
    pending.settled = true;
    if (pending.timer !== null) clearTimeout(pending.timer);
    if (outcome.ok) pending.resolve(outcome.response);
    else pending.reject(outcome.error);
    // Release the slot and continue with whatever is queued next.
    if (inFlight === pending) {
      inFlight = null;
      pump();
    }
  }

  function run(pending: PendingCommand): void {
    const controller = new AbortController();
    pending.controller = controller;
    pending.timer = setTimeout(() => {
      settle(
        pending,
        { ok: false, error: new OBDTimeoutError(`command "${pending.command}" timed out after ${timeoutMs}ms`) },
      );
      // Best-effort: let the transport know to stop waiting for a response.
      controller.abort();
    }, timeoutMs);

    let sent: Promise<OBDResponse>;
    try {
      sent = transport.send(pending.command);
    } catch (error) {
      settle(
        pending,
        { ok: false, error: toError(error, `transport rejected command "${pending.command}"`) },
      );
      return;
    }

    void sent.then(
      (response) => {
        // If we already timed out or the session was closed, this response is stale.
        if (!controller.signal.aborted) settle(pending, { ok: true, response });
      },
      (error: unknown) => {
        // Timeout/close already settled the command; only surface transport failures.
        if (!controller.signal.aborted) {
          settle(pending, { ok: false, error: toError(error, "transport send failed") });
        }
      },
    );
  }

  function pump(): void {
    if (closed || inFlight !== null) return;
    const next = queue.shift();
    if (!next) return;
    inFlight = next;
    run(next);
  }

  function send(command: OBDCommand): Promise<OBDResponse> {
    if (closed) return Promise.reject(new OBDAbortedError("session is closed"));
    let resolve!: (response: OBDResponse) => void;
    let reject!: (error: Error) => void;
    const promise = new Promise<OBDResponse>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    const pending: PendingCommand = {
      command,
      controller: null,
      timer: null,
      settled: false,
      resolve,
      reject,
    };
    queue.push(pending);
    pump();
    return promise;
  }

  function close(): void {
    if (closed) return;
    closed = true;
    const pendingAll = inFlight ? [inFlight, ...queue] : [...queue];
    queue = [];
    for (const pending of pendingAll) {
      settle(pending, { ok: false, error: new OBDAbortedError("session closed") });
      if (pending.controller) pending.controller.abort();
    }
    // Fire-and-forget: `close()` returns void, so a failing transport close is
    // swallowed rather than surfacing as an unhandled rejection.
    Promise.resolve(transport.close()).catch(() => {});
  }

  return { send, close };
}

function toError(error: unknown, fallbackMessage: string): Error {
  if (error instanceof Error) return error;
  const message = typeof error === "string" ? error : String(error);
  return new OBDTransportError(message || fallbackMessage);
}
