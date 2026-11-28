/**
 * Transport-level OBD-II types shared by every adapter implementation
 * (Web Bluetooth, USB/serial bridge, test fakes).
 */

/** A single command line sent to an adapter, e.g. `"01 0C"` or `"ATZ"`. */
export type OBDCommand = string;

/** Raw response text from the adapter, with trailing newlines stripped. */
export interface OBDResponse {
  data: string;
}

/**
 * A bidirectional link to an OBD-II adapter.
 *
 * Implementations must settle `send` exactly once per call and stop producing
 * responses after `close()`. Transports are deliberately dumb: command
 * validation lives in `guard.ts`, while serialization, timeouts and aborts
 * live in the session (`session.ts`).
 */
export interface OBDTransport {
  /** Stable identifier for logs/UI, e.g. the device name. */
  readonly id: string;
  send(command: OBDCommand): Promise<OBDResponse>;
  close(): void | Promise<void>;
}

/** Options for `createSession`. */
export interface CreateSessionOptions {
  /** Per-command timeout in milliseconds (default {@link DEFAULT_COMMAND_TIMEOUT_MS}). */
  timeoutMs?: number;
}

/** A session over a transport: serial command queue + per-command timeout + abort. */
export interface OBDSession {
  /** Queue a command. Commands run one at a time, in the order they were queued. */
  send(command: OBDCommand): Promise<OBDResponse>;
  /** Abort any in-flight command, reject queued ones, close the transport. Idempotent. */
  close(): void;
}

/**
 * Default per-command timeout: generous for BLE/USB adapters, short enough to
 * feel instant on a live scan.
 */
export const DEFAULT_COMMAND_TIMEOUT_MS = 2000;
