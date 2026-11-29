// Web Bluetooth transport for a BLE ELM327 adapter (PLAN.md §8.11). Needs https or localhost, Chrome,
// and `connect()` called from a tap. Tested against the Innova 3210RS's reported layout: service FFF0,
// notify FFF1, write FFF2. The types below are the small part of the Web Bluetooth API used here.
import { AdapterNotFoundError, DisconnectedError } from "../errors";
import type { ObdTransport } from "../transport";

export interface BleCharacteristic {
  readonly uuid: string;
  readonly properties: { readonly notify: boolean; readonly indicate: boolean; readonly write: boolean; readonly writeWithoutResponse: boolean };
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
  requestDevice(options: { acceptAllDevices: boolean; optionalServices: Array<number | string> }): Promise<BleDevice>;
}

export const DEFAULT_BLE_SERVICES: Array<number | string> = [0xfff0, 0xffe0, 0x18f0];

/** BLE packets carry about 20 bytes. */
const CHUNK_BYTES = 20;

const NO_ADAPTER =
  "No OBD adapter found on this device. If your adapter uses another Bluetooth service, add its UUID to OBD_BLE_EXTRA_SERVICES.";

export function isWebBluetoothSupported(nav: unknown = globalThis.navigator): boolean {
  return typeof (nav as { bluetooth?: { requestDevice?: unknown } } | undefined)?.bluetooth?.requestDevice === "function";
}

export class WebBluetoothTransport implements ObdTransport {
  readonly kind = "webbluetooth" as const;
  private server: BleServer | null = null;
  private writer: BleCharacteristic | null = null;
  private readonly dataListeners = new Set<(chunk: string) => void>();
  private readonly dropListeners = new Set<(reason: string) => void>();

  constructor(private readonly opts: { bluetooth?: BluetoothLike; services?: Array<number | string> } = {}) {}

  async connect(): Promise<void> {
    const bluetooth = this.opts.bluetooth ?? (globalThis.navigator as unknown as { bluetooth: BluetoothLike }).bluetooth;
    const services = this.opts.services ?? DEFAULT_BLE_SERVICES;
    // First, so Chrome still counts it as the user's tap.
    const device = await bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: services });
    if (!device.gatt) throw new AdapterNotFoundError(NO_ADAPTER);
    const server = await device.gatt.connect();

    try {
      const { notify, write } = await findCharacteristics(server, services);
      const decoder = new TextDecoder("ascii");
      notify.addEventListener("characteristicvaluechanged", () => {
        if (this.server !== server || !notify.value) return;
        const text = decoder.decode(notify.value);
        for (const cb of this.dataListeners) cb(text);
      });
      await notify.startNotifications();
      this.server = server;
      this.writer = write;
    } catch (error) {
      server.disconnect();
      throw error;
    }

    device.addEventListener("gattserverdisconnected", () => {
      // After our own disconnect() the server is already cleared, so this is only a drop.
      if (this.server !== server) return;
      this.server = null;
      this.writer = null;
      for (const cb of this.dropListeners) cb("Bluetooth connection lost");
    });
  }

  async write(ascii: string): Promise<void> {
    const bytes = new TextEncoder().encode(ascii);
    for (let start = 0; start < bytes.length; start += CHUNK_BYTES) {
      const writer = this.writer;
      if (!writer) throw new DisconnectedError();
      const chunk = bytes.slice(start, start + CHUNK_BYTES);
      if (writer.properties.writeWithoutResponse && writer.writeValueWithoutResponse) {
        await writer.writeValueWithoutResponse(chunk);
      } else {
        await writer.writeValue(chunk);
      }
    }
    if (!this.writer) throw new DisconnectedError();
  }

  onData(cb: (chunk: string) => void): () => void {
    this.dataListeners.add(cb);
    return () => void this.dataListeners.delete(cb);
  }

  onDisconnect(cb: (reason: string) => void): () => void {
    this.dropListeners.add(cb);
    return () => void this.dropListeners.delete(cb);
  }

  async disconnect(): Promise<void> {
    const server = this.server;
    this.server = null;
    this.writer = null;
    server?.disconnect();
  }

  isConnected(): boolean {
    return this.server !== null;
  }
}

/** The first candidate service the adapter has, with its characteristics picked by what they can do. */
async function findCharacteristics(server: BleServer, services: Array<number | string>) {
  for (const uuid of services) {
    let service: BleService;
    try {
      service = await server.getPrimaryService(uuid);
    } catch {
      continue; // the adapter doesn't have this one
    }
    const all = await service.getCharacteristics();
    const notify = all.find((c) => c.properties.notify || c.properties.indicate);
    const writable = all.filter((c) => c.properties.writeWithoutResponse || c.properties.write);
    // Adapters with two characteristics write on the one that doesn't notify; some use one for both.
    const write = writable.find((c) => c !== notify) ?? writable[0];
    if (notify && write) return { notify, write };
    break;
  }
  throw new AdapterNotFoundError(NO_ADAPTER);
}
