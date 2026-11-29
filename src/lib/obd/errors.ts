// Typed OBD error taxonomy (PLAN.md §8.2).
//
// Every failure mode the session layer can hit has its own class so the UI
// can map `instanceof` to a user-facing message key instead of parsing raw
// adapter text. Raw `NO DATA` / `7F xx yy` responses are *soft* (a PID the
// car doesn't support), hard failures (bus, timeout, disconnect) surface the
// dealer-facing copy from §8.2 as the default message.

export class ObdError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** `NO DATA` — car doesn't support the PID/command. Silently "not supported". */
export class NoDataError extends ObdError {}

/** `UNABLE TO CONNECT` — ignition likely off. */
export class CarNotRespondingError extends ObdError {
  constructor(
    message = "The car isn't answering. Turn the ignition ON (engine running is best) and try again.",
  ) {
    super(message);
  }
}

/** `CAN ERROR` / `BUS ERROR` / `BUS INIT: ...ERROR`. */
export class BusError extends ObdError {
  constructor(message = "The adapter can't talk to this car's network. Re-seat the adapter and retry.") {
    super(message);
  }
}

/** `BUFFER FULL` — retry once, then treat as BusError. */
export class BufferFullError extends ObdError {}

/** `STOPPED` — retry once. */
export class StoppedError extends ObdError {}

/** `?` — adapter rejected the command (tolerate for optional AT commands). */
export class UnknownCommandError extends ObdError {}

/** UDS negative response `7F <service> <nrc>` — treat as not supported. */
export class NegativeResponseError extends ObdError {
  readonly service: number;
  readonly nrc: number;

  constructor(service: number, nrc: number) {
    super(
      `Negative response: service=0x${service.toString(16).padStart(2, "0")} nrc=0x${nrc
        .toString(16)
        .padStart(2, "0")}`,
    );
    this.service = service;
    this.nrc = nrc;
  }
}

/** No `>` prompt before the timeout. */
export class TimeoutError extends ObdError {
  constructor(message = "The adapter stopped responding.") {
    super(message);
  }
}

/** Transport dropped mid-session. */
export class DisconnectedError extends ObdError {
  constructor(message = "Bluetooth connection lost. Keep the phone close to the car and reconnect.") {
    super(message);
  }
}

/** A non-allowlisted command was attempted (PLAN.md §8.3).
 *  Developer error — this must never reach customers. */
export class ForbiddenCommandError extends ObdError {}

/** `ATZ` produced no ELM327 banner — no adapter in reach. */
export class AdapterNotFoundError extends ObdError {}
/** Text the parser can't make sense of: bad hex, frames out of order, a message cut short (PLAN.md §8.5). */
export class MalformedResponseError extends ObdError {}

/** The car uses a pre-CAN protocol that the parser doesn't support yet (PLAN.md §8.4). */
export class UnsupportedProtocolError extends ObdError {
  constructor(message = "Older car protocol detected: limited support. This scan needs a CAN car (US model year 2008 or newer).") {
    super(message);
  }
}

/**
 * Stable code for an error, used in `ScanResult.errors` and by the UI's error catalog.
 * Anything that isn't an `ObdError` is `UNKNOWN`.
 */
export function obdErrorCode(error: unknown): string {
  if (error instanceof NoDataError) return "NO_DATA";
  if (error instanceof CarNotRespondingError) return "CAR_NOT_RESPONDING";
  if (error instanceof BusError) return "BUS_ERROR";
  if (error instanceof BufferFullError) return "BUFFER_FULL";
  if (error instanceof StoppedError) return "STOPPED";
  if (error instanceof UnknownCommandError) return "UNKNOWN_COMMAND";
  if (error instanceof NegativeResponseError) return "NEGATIVE_RESPONSE";
  if (error instanceof TimeoutError) return "TIMEOUT";
  if (error instanceof DisconnectedError) return "DISCONNECTED";
  if (error instanceof ForbiddenCommandError) return "FORBIDDEN_COMMAND";
  if (error instanceof AdapterNotFoundError) return "ADAPTER_NOT_FOUND";
  if (error instanceof MalformedResponseError) return "MALFORMED_RESPONSE";
  if (error instanceof UnsupportedProtocolError) return "UNSUPPORTED_PROTOCOL";
  return "UNKNOWN";
}
