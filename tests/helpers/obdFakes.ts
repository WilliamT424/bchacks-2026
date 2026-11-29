// Fake transports for OBD tests. No timers unless a test asks for them.
import type { ObdTransport } from "@/lib/obd/transport";
import { loadTranscript } from "./transcript";

/**
 * A transport that answers each command through `reply` and delivers the text in chunks of `chunkSize`
 * characters (1 = one character at a time). `reply` returning null means silence.
 */
export class ScriptTransport implements ObdTransport {
  readonly kind = "mock" as const;
  readonly written: string[] = [];
  connected = true;
  private data = new Set<(chunk: string) => void>();
  private drops = new Set<(reason: string) => void>();

  constructor(
    private reply: (command: string, index: number) => string | null,
    private chunkSize = 1,
  ) {}

  async connect() {
    this.connected = true;
  }
  async write(ascii: string) {
    const command = ascii.replace(/\r$/, "");
    this.written.push(command);
    const text = this.reply(command, this.written.length - 1);
    if (text === null) return;
    queueMicrotask(() => {
      for (let i = 0; i < text.length; i += this.chunkSize) {
        for (const cb of this.data) cb(text.slice(i, i + this.chunkSize));
      }
    });
  }
  onData(cb: (chunk: string) => void) {
    this.data.add(cb);
    return () => this.data.delete(cb);
  }
  onDisconnect(cb: (reason: string) => void) {
    this.drops.add(cb);
    return () => this.drops.delete(cb);
  }
  async disconnect() {
    this.connected = false;
  }
  isConnected() {
    return this.connected;
  }
  /** Simulate the link dropping on its own. */
  drop() {
    this.connected = false;
    for (const cb of this.drops) cb("Bluetooth connection lost");
  }
}

/**
 * Replays a golden transcript: each command gets the transcript's answer (CR line endings, prompt at the end).
 * Commands the transcript doesn't contain get `NO DATA`, as a car would for an unsupported PID.
 */
export function replayTransport(file: string, chunkSize = 7): ScriptTransport {
  const answers = new Map(loadTranscript(file).map((e) => [e.command, e.response]));
  return new ScriptTransport((command) => {
    const answer = answers.get(command) ?? "NO DATA";
    return `${answer.split("\n").join("\r")}\r\r>`;
  }, chunkSize);
}
