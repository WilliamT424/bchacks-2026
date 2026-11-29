// ELM327 session: one command at a time over any transport (PLAN.md §8.2, §8.4, §8.10).
//
// - Every command passes the read-only allowlist first (guard.ts). A forbidden command never reaches the transport.
// - Only one command is in flight. Later calls wait their turn.
// - BLE delivers ~20-byte fragments, so text is collected until the adapter's `>` prompt.
// - Answers are normalised: line endings, an echoed command, `SEARCHING...` and `BUS INIT: ...` are removed.
// Pure TypeScript: no DOM, no Node APIs.

import {
  AdapterNotFoundError,
  BusError,
  DisconnectedError,
  ObdError,
  StoppedError,
  TimeoutError,
} from "./errors";
import { assertAllowedCommand } from "./guard";
import type { ObdTransport } from "./transport";

export interface SendOptions {
  timeoutMs?: number;
  retries?: number;
}

export interface SessionOptions {
  /** Receives `>COMMAND` for each command sent and every answer line, for the dev raw log. */
  onLog?: (line: string) => void;
  /** Use this timeout for every command instead of the §8.10 policy. For tests. */
  timeoutMs?: number;
}

interface Waiter {
  resolve: (text: string) => void;
  reject: (error: Error) => void;
}

/** Timeout and retry policy per command type (§8.10). The first OBD request may trigger a protocol search. */
export function policyFor(command: string, firstObdRequest: boolean): Required<SendOptions> {
  if (command === "ATZ") return { timeoutMs: 3000, retries: 1 };
  if (command.startsWith("AT")) return { timeoutMs: 1000, retries: 1 };
  if (firstObdRequest) return { timeoutMs: 10000, retries: 0 };
  const mode = command.slice(0, 2);
  if (mode === "01" || mode === "02") return { timeoutMs: 2000, retries: 1 };
  return { timeoutMs: 3000, retries: 1 }; // 03, 07, 0A, 09
}

export class Elm327Session {
  private queue: Promise<unknown> = Promise.resolve();
  private buffer = "";
  private waiter: Waiter | null = null;
  private dropped: DisconnectedError | null = null;
  private obdRequestSent = false;
  private readonly unsubscribe: Array<() => void>;

  /** True once the adapter printed `SEARCHING...` (it was looking for the car's protocol). */
  searched = false;

  constructor(
    private readonly transport: ObdTransport,
    private readonly options: SessionOptions = {},
  ) {
    this.unsubscribe = [
      transport.onData((chunk) => this.onChunk(chunk)),
      transport.onDisconnect(() => this.onDrop()),
    ];
  }

  /** False after the transport dropped. A dropped session can't be reused: reconnect and make a new one. */
  get alive(): boolean {
    return this.dropped === null;
  }

  /**
   * Send one command and resolve with the normalised answer (no prompt, lines joined with `\n`).
   * Rejects with `ForbiddenCommandError` before sending anything if the command isn't allowlisted,
   * `TimeoutError` after the retries, `DisconnectedError` if the link drops, `BusError` after a second
   * `BUFFER FULL`, and `StoppedError` after a second `STOPPED`. Other adapter errors (`NO DATA`, `?`, …) are
   * returned as text for the parser to classify.
   */
  send(command: string, options: SendOptions = {}): Promise<string> {
    try {
      assertAllowedCommand(command);
    } catch (error) {
      return Promise.reject(error);
    }
    const cmd = command.trim().toUpperCase();
    const run = () => this.sendWithRetries(cmd, options);
    const result = this.queue.then(run, run);
    this.queue = result.catch(() => undefined);
    return result;
  }

  /**
   * Adapter setup, steps 1–7 of §8.4. Returns the version banner (e.g. `ELM327 v1.5`).
   * The handshake with the car (`0100`, `ATDPN`, `ATRV`) is the scan orchestrator's job.
   */
  async init(): Promise<{ version: string }> {
    let banner: string;
    try {
      banner = await this.send("ATZ");
    } catch (error) {
      if (error instanceof TimeoutError) {
        throw new AdapterNotFoundError("The adapter didn't answer. Check it is plugged in and its light is on.");
      }
      throw error;
    }
    const version = banner.split("\n").find((line) => /ELM327/i.test(line));
    if (!version) throw new AdapterNotFoundError("This device answered, but it isn't an ELM327 OBD adapter.");

    if (!isOk(await this.sendQuietly("ATE0"))) await this.sendQuietly("ATE0"); // retry once
    await this.sendQuietly("ATL0");
    await this.sendQuietly("ATS1"); // the parser also handles spaces off
    if (!isOk(await this.sendQuietly("ATH1"))) {
      throw new AdapterNotFoundError("The adapter refused a setup command (ATH1). Try another adapter.");
    }
    if (!isOk(await this.sendQuietly("ATSP0"))) {
      throw new AdapterNotFoundError("The adapter refused a setup command (ATSP0). Try another adapter.");
    }
    await this.sendQuietly("ATAT1"); // `?` is fine
    return { version: version.trim() };
  }

  /** Stop listening to the transport. Doesn't disconnect it. */
  close(): void {
    for (const off of this.unsubscribe) off();
    this.waiter?.reject(new DisconnectedError("Session closed."));
    this.waiter = null;
  }

  /** Send, turning a timeout into an empty answer. For setup commands whose failure is tolerated. */
  private async sendQuietly(command: string): Promise<string> {
    try {
      return await this.send(command);
    } catch (error) {
      if (error instanceof TimeoutError) return "";
      throw error;
    }
  }

  private async sendWithRetries(cmd: string, options: SendOptions): Promise<string> {
    const policy = policyFor(cmd, !cmd.startsWith("AT") && !this.obdRequestSent);
    if (!cmd.startsWith("AT")) this.obdRequestSent = true;
    const timeoutMs = options.timeoutMs ?? this.options.timeoutMs ?? policy.timeoutMs;
    const retries = options.retries ?? policy.retries;

    let busyRetried = false;
    for (let attempt = 0; ; attempt++) {
      let text: string;
      try {
        text = await this.exchange(cmd, timeoutMs);
      } catch (error) {
        if (error instanceof TimeoutError && attempt < retries) continue;
        throw error;
      }
      const lines = text.split("\n");
      const bufferFull = lines.includes("BUFFER FULL");
      const stopped = lines.includes("STOPPED");
      if (bufferFull || stopped) {
        if (!busyRetried) {
          busyRetried = true;
          continue;
        }
        throw bufferFull ? new BusError() : new StoppedError("The adapter stopped twice in a row.");
      }
      return text;
    }
  }

  private exchange(cmd: string, timeoutMs: number): Promise<string> {
    if (this.dropped) return Promise.reject(this.dropped);
    this.buffer = ""; // drop anything left over from a timed-out command
    return new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiter = null;
        reject(new TimeoutError());
      }, timeoutMs);
      const waiter: Waiter = {
        resolve: (text) => {
          clearTimeout(timer);
          resolve(this.normalize(cmd, text));
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      };
      this.waiter = waiter;
      this.log(`>${cmd}`);
      this.transport.write(`${cmd}\r`).catch((error: unknown) => {
        if (this.waiter !== waiter) return; // this command already timed out; a later one is waiting
        this.waiter = null;
        waiter.reject(error instanceof ObdError ? error : new DisconnectedError());
      });
    });
  }

  private onChunk(chunk: string): void {
    this.buffer += chunk;
    const prompt = this.buffer.indexOf(">");
    if (prompt === -1 || !this.waiter) return;
    const text = this.buffer.slice(0, prompt);
    this.buffer = this.buffer.slice(prompt + 1);
    const waiter = this.waiter;
    this.waiter = null;
    waiter.resolve(text);
  }

  private onDrop(): void {
    this.dropped = new DisconnectedError();
    const waiter = this.waiter;
    this.waiter = null;
    waiter?.reject(this.dropped);
  }

  private normalize(cmd: string, text: string): string {
    const echo = cmd.replace(/\s+/g, "");
    const lines: string[] = [];
    for (const raw of text.split(/\r\n|\r|\n/)) {
      const line = raw.trim();
      if (!line) continue;
      if (line.replace(/\s+/g, "").toUpperCase() === echo) continue;
      if (/^SEARCHING\.*$/i.test(line)) {
        this.searched = true;
        continue;
      }
      if (/^BUS INIT/i.test(line) && !/ERROR/i.test(line)) continue;
      lines.push(line);
      this.log(line);
    }
    return lines.join("\n");
  }

  private log(line: string): void {
    this.options.onLog?.(line);
  }
}

function isOk(text: string): boolean {
  return text.split("\n").some((line) => line.trim().toUpperCase() === "OK");
}
