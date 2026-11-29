// Web Bluetooth transport (PLAN.md §8.1, §8.11): talks to a BLE ELM327 adapter
// from Chrome on Android. No `@types/web-bluetooth` — only the minimal
// structural types below are exported and used, so the module stays pure
// TypeScript and testable with plain fake objects.

import { AdapterNotFoundError, DisconnectedError } from "../errors";
import type { ObdTransport } from "../transport";

export interface BleCharacteristic {
  readonly uuid: string;
  readonly properties: {
    readonly notify: boolean;
    readonly indicate: boolean;
    readonly write: boolean;
    readonly writeWithoutResponse: boolean;
  };
  readonly value?: DataView | null; // holds the latest notification
  startNotifications(): Promise<unknown>;
  addEventListener(type: "characteristicvaluechanged", listener: () => void): void;
  writeValue(data: Uint8Array): Promise<void>;
  writeValueWithoutResponse?(data: Uint8Array): Promise<void>;
}

export interface BleService {
  readonly uuid: string;
  getCharacteristics(): Promise<BleCharacteristic[]>;
}

export interface BleServer {
  readonly connected: boolean;
  getPrimaryService(uuid: number | string): Promise<BleService>;
  disconnect(): void;
}

export interface BleDevice {
  readonly name?: string;
  readonly gatt?: { connect(): Promise<BleServer> };
  addEventListener(type: "gattserverdisconnected", listener: () => void): void;
}

export interface BluetoothLike {
  requestDevice(options: {
    acceptAllDevices: boolean;
    optionalServices: Array<number | string>;
  }): Promise<BleDevice>;
}

/** Common BLE ELM327 service UUIDs; extendable via `OBD_BLE_EXTRA_SERVICES`. */
export const DEFAULT_BLE_SERVICES: Array<number | string> = [0xfff0, 0xffe0, 0x18f0];

const ADAPTER_NOT_FOUND_MESSAGE =
  "No OBD adapter found on this device. If your adapter uses another Bluetooth service, add its UUID to OBD_BLE_EXTRA_SERVICES.";

/** BLE notifications and commands are ASCII on ELM327 adapters. */
const decoder = new TextDecoder("ascii");
const encoder = new TextEncoder();

/** BLE MTU-safe write size: chunk writes to at most 20 bytes. */
const MAX_WRITE_BYTES = 20;

/**
 * True only when `nav.bluetooth.requestDevice` is a function.
 * Never throws, even for `undefined` or `{}` (e.g. Safari on iOS).
 */
export function isWebBluetoothSupported(nav: unknown = globalThis.navigator): boolean {
  if (typeof nav !== "object" || nav === null) return false;
  const bluetooth = (nav as { bluetooth?: unknown }).bluetooth;
  if (typeof bluetooth !== "object" || bluetooth === null) return false;
  return typeof (bluetooth as { requestDevice?: unknown }).requestDevice === "function";
}

export interface WebBluetoothTransportOptions {
  /** Injectable for tests. Defaults to `navigator.bluetooth`, read in `connect()`, never at import time. */
  bluetooth?: BluetoothLike;
  /** Candidate service UUIDs, tried in order. Defaults to `DEFAULT_BLE_SERVICES`. */
  services?: Array<number | string>;
}

export class WebBluetoothTransport implements ObdTransport {
  readonly kind = "webbluetooth" as const;
  private readonly bluetooth?: BluetoothLike;
  private readonly services: Array<number | string>;
  private connected = false;
  private server: BleServer | null = null;
  private writeChar: BleCharacteristic | null = null;
  private readonly dataListeners = new Set<(chunk: string) => void>();
  private readonly dropListeners = new Set<(reason: string) => void>();

  constructor(opts: WebBluetoothTransportOptions = {}) {
    this.bluetooth = opts.bluetooth;
    this.services = opts.services ?? DEFAULT_BLE_SERVICES;
  }

  async connect(): Promise<void> {
    if (this.connected) return;

    const bluetooth =
      this.bluetooth ?? (globalThis.navigator as { bluetooth?: BluetoothLike } | undefined)?.bluetooth;
    if (!bluetooth || typeof bluetooth.requestDevice !== "function") {
      throw new AdapterNotFoundError(ADAPTER_NOT_FOUND_MESSAGE);
    }

    // The user's tap on the picker happens here, so it must come first.
    const device = await bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: this.services,
    });
    if (!device?.gatt) {
      throw new AdapterNotFoundError(ADAPTER_NOT_FOUND_MESSAGE);
    }

    const server = await device.gatt.connect();
    this.server = server;

    // Try each candidate service in order; skip ones that reject.
    // Characteristics are discovered by properties, never hard-coded IDs.
    for (const uuid of this.services) {
      let service: BleService | undefined;
      try {
        service = await server.getPrimaryService(uuid);
      } catch {
        continue; // this adapter doesn't expose the service
      }

      const characteristics = await service.getCharacteristics();
      const notify = characteristics.find((c) => c.properties.notify || c.properties.indicate);
      const write = characteristics.find((c) => c.properties.writeWithoutResponse || c.properties.write);
      if (!notify || !write) {
        this.teardown();
        throw new AdapterNotFoundError(ADAPTER_NOT_FOUND_MESSAGE);
      }

      this.writeChar = write;
      await this.subscribe(device, notify);
      this.connected = true;
      return;
    }

    this.teardown();
    throw new AdapterNotFoundError(ADAPTER_NOT_FOUND_MESSAGE);
  }

  async write(ascii: string): Promise<void> {
    if (!this.connected || !this.writeChar) throw new DisconnectedError();
    const characteristic = this.writeChar;
    const bytes = encoder.encode(ascii);
    const preferWriteWithoutResponse =
      characteristic.properties.writeWithoutResponse &&
      typeof characteristic.writeValueWithoutResponse === "function";
    // Send in order, awaiting each chunk of at most 20 bytes.
    for (let offset = 0; offset < bytes.length; offset += MAX_WRITE_BYTES) {
      const chunk = bytes.subarray(offset, offset + MAX_WRITE_BYTES);
      if (preferWriteWithoutResponse) {
        await characteristic.writeValueWithoutResponse!(chunk);
      } else {
        await characteristic.writeValue(chunk);
      }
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
    this.server?.disconnect();
  }

  isConnected(): boolean {
    return this.connected;
  }

  private subscribe(device: BleDevice, characteristic: BleCharacteristic): Promise<void> {
    const onValue = (): void => {
      const value = characteristic.value;
      if (!value) return;
      const text = decoder.decode(new Uint8Array(value.buffer, value.byteOffset, value.byteLength));
      for (const cb of this.dataListeners) cb(text);
    };
    const onDisconnected = (): void => {
      // Our own `disconnect()` clears this flag first, so a late
      // `gattserverdisconnected` event must not be reported as a drop.
      if (!this.connected) return;
      this.connected = false;
      for (const cb of this.dropListeners) cb("Bluetooth connection lost");
    };
    characteristic.addEventListener("characteristicvaluechanged", onValue);
    device.addEventListener("gattserverdisconnected", onDisconnected);
    return characteristic.startNotifications();
  }

  private teardown(): void {
    this.connected = false;
    this.server?.disconnect();
    this.server = null;
    this.writeChar = null;
  }
}

