// Mock transport: a scenario car behind a simulated Bluetooth link (PLAN.md §9.1).
// Answers arrive after a short random delay, split into 1–20 character fragments like BLE notifications,
// so the session's framing is exercised exactly as on a real adapter. Pure TypeScript.

import { MockEcu } from "../../sim/mockEcu";
import type { Scenario } from "../../sim/scenario";
import { DisconnectedError } from "../errors";
import type { ObdTransport } from "../transport";

export interface MockTransportOptions {
  /** Delay before each answer, picked uniformly in this range. Defaults to the scenario's, else 20–80 ms (§10.3). */
  latencyMs?: [number, number];
  /** Split answers into 1–20 character chunks. Defaults to the scenario's, else true. */
  fragment?: boolean;
  /** Random source in [0, 1), injectable for repeatable tests. */
  random?: () => number;
}

export class MockTransport implements ObdTransport {
  readonly kind = "mock" as const;
  readonly ecu: MockEcu;
  private connected = false;
  private commands = 0;
  private pending = "";
  private readonly dataListeners = new Set<(chunk: string) => void>();
  private readonly dropListeners = new Set<(reason: string) => void>();
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  private readonly latency: [number, number];
  private readonly fragment: boolean;
  private readonly random: () => number;

  constructor(
    readonly scenario: Scenario,
    options: MockTransportOptions = {},
  ) {
    this.ecu = new MockEcu(scenario);
    const behavior = scenario.adapter.behavior;
    this.latency = options.latencyMs ?? behavior?.latencyMs ?? [20, 80];
    this.fragment = options.fragment ?? behavior?.fragment ?? true;
    this.random = options.random ?? Math.random;
  }

  async connect(): Promise<void> {
    this.connected = true;
  }

  async write(ascii: string): Promise<void> {
    if (!this.connected) throw new DisconnectedError();
    this.pending += ascii;
    let end: number;
    while ((end = this.pending.indexOf("\r")) !== -1) {
      const command = this.pending.slice(0, end);
      this.pending = this.pending.slice(end + 1);
      this.handle(command);
    }
  }

  onData(cb: (chunk: string) => void): () => void {
    this.dataListeners.add(cb);
    return () => this.dataListeners.delete(cb);
  }

  onDisconnect(cb: (reason: string) => void): () => void {
    this.dropListeners.add(cb);
    return () => this.dropListeners.delete(cb);
  }

  async disconnect(): Promise<void> {
    this.connected = false;
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
  }

  isConnected(): boolean {
    return this.connected;
  }

  private handle(command: string): void {
    this.commands++;
    const dropAfter = this.scenario.adapter.behavior?.disconnectAfterCommands;
    if (dropAfter !== undefined && this.commands > dropAfter) {
      this.later(() => {
        if (!this.connected) return;
        this.connected = false;
        for (const cb of this.dropListeners) cb("Bluetooth connection lost");
      });
      return;
    }
    const lines = this.ecu.respond(command);
    if (lines === null) return; // no adapter: silence, so the session times out
    const text = `${lines.join("\r")}\r\r>`;
    this.later(() => {
      for (const chunk of this.chunks(text)) for (const cb of this.dataListeners) cb(chunk);
    });
  }

  private later(fn: () => void): void {
    const [min, max] = this.latency;
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      fn();
    }, min + this.random() * (max - min));
    this.timers.add(timer);
  }

  private chunks(text: string): string[] {
    if (!this.fragment) return [text];
    const out: string[] = [];
    for (let i = 0; i < text.length; ) {
      const size = 1 + Math.floor(this.random() * 20);
      out.push(text.slice(i, i + size));
      i += size;
    }
    return out;
  }
}
