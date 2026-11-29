// Transport interface (PLAN.md §8.1). Everything that carries text to and from an ELM327 adapter
// implements it: Web Bluetooth on the phone, the mock car in demo mode and tests, and a dev WebSocket bridge.
// Pure TypeScript: no DOM, no Node APIs.

export type TransportKind = "webbluetooth" | "mock" | "websocket";

export interface ObdTransport {
  readonly kind: TransportKind;
  connect(): Promise<void>;
  /** Sends exactly the text it is given. The session appends the `\r` that ends a command. */
  write(ascii: string): Promise<void>;
  /** Incoming text. Chunks can be any size (BLE delivers about 20 bytes at a time). Returns an unsubscribe function. */
  onData(cb: (chunk: string) => void): () => void;
  /** Called when the link drops on its own, not after `disconnect()`. Returns an unsubscribe function. */
  onDisconnect(cb: (reason: string) => void): () => void;
  disconnect(): Promise<void>;
  isConnected(): boolean;
}
