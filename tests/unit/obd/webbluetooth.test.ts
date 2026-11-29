import { describe, expect, it, vi } from "vitest";
import { AdapterNotFoundError, DisconnectedError } from "@/lib/obd/errors";
import {
  isWebBluetoothSupported,
  WebBluetoothTransport,
  type BleCharacteristic,
  type BluetoothLike,
} from "@/lib/obd/transports/webbluetooth";

type Props = Partial<BleCharacteristic["properties"]>;

function characteristic(uuid: string, props: Props, withoutResponse = true) {
  const listeners: Array<() => void> = [];
  const sent: string[] = [];
  const record = async (data: Uint8Array) => void sent.push(new TextDecoder().decode(data));
  const fake = {
    uuid,
    properties: { notify: false, indicate: false, write: false, writeWithoutResponse: false, ...props },
    value: null as DataView | null,
    startNotifications: vi.fn(async () => {}),
    addEventListener: (_type: string, listener: () => void) => void listeners.push(listener),
    writeValue: vi.fn(record),
    writeValueWithoutResponse: withoutResponse ? vi.fn(record) : undefined,
    sent,
    receive(text: string) {
      fake.value = new DataView(new TextEncoder().encode(text).buffer);
      for (const listener of listeners) listener();
    },
  };
  return fake;
}

function adapter(services: Record<number, Array<ReturnType<typeof characteristic>>>) {
  const drops: Array<() => void> = [];
  const server = {
    connected: true,
    getPrimaryService: async (uuid: number | string) => {
      const characteristics = services[uuid as number];
      if (!characteristics) throw new Error("no such service");
      return { uuid: String(uuid), getCharacteristics: async () => characteristics };
    },
    disconnect: vi.fn(),
  };
  const bluetooth: BluetoothLike = {
    requestDevice: async () => ({
      gatt: { connect: async () => server },
      addEventListener: (_type: string, listener: () => void) => void drops.push(listener),
    }),
  };
  return { bluetooth, server, drop: () => drops.forEach((listener) => listener()) };
}

const single = () => characteristic("ffe1", { notify: true, writeWithoutResponse: true });

async function connected(services: Parameters<typeof adapter>[0]) {
  const fake = adapter(services);
  const transport = new WebBluetoothTransport({ bluetooth: fake.bluetooth });
  await transport.connect();
  return { transport, ...fake };
}

describe("WebBluetoothTransport", () => {
  it("detects browser support", () => {
    expect(isWebBluetoothSupported(undefined)).toBe(false);
    expect(isWebBluetoothSupported({})).toBe(false);
    expect(isWebBluetoothSupported({ bluetooth: { requestDevice: () => {} } })).toBe(true);
  });

  it("skips missing services and uses one characteristic for both directions", async () => {
    const both = single();
    const { transport } = await connected({ 0xffe0: [both] });
    await transport.write("0100\r");
    expect(both.writeValueWithoutResponse).toHaveBeenCalledTimes(1);
    expect(both.sent).toEqual(["0100\r"]);
  });

  it("writes on the second characteristic, even if the notify one is also writable (Innova layout)", async () => {
    const fff1 = characteristic("fff1", { notify: true, write: true });
    const fff2 = characteristic("fff2", { write: true }, false);
    const { transport } = await connected({ 0xfff0: [fff1, fff2] });
    await transport.write("ATZ\r");
    expect(fff2.sent).toEqual(["ATZ\r"]);
    expect(fff1.sent).toEqual([]);
  });

  it("sends long text in 20-byte chunks, in order", async () => {
    const both = single();
    const { transport } = await connected({ 0xffe0: [both] });
    const text = "ABCDEFGHIJ".repeat(4) + "12345";
    await transport.write(text);
    expect(both.sent.map((chunk) => chunk.length)).toEqual([20, 20, 5]);
    expect(both.sent.join("")).toBe(text);
  });

  it("delivers notifications as text until unsubscribed", async () => {
    const both = single();
    const { transport } = await connected({ 0xffe0: [both] });
    const seen: string[] = [];
    const off = transport.onData((chunk) => seen.push(chunk));
    both.receive("41 00\r");
    off();
    both.receive("ignored");
    expect(seen).toEqual(["41 00\r"]);
  });

  it("rejects a device with no candidate service", async () => {
    const fake = adapter({});
    const transport = new WebBluetoothTransport({ bluetooth: fake.bluetooth });
    await expect(transport.connect()).rejects.toThrow(AdapterNotFoundError);
    expect(fake.server.disconnect).toHaveBeenCalled();
    expect(transport.isConnected()).toBe(false);
  });

  it("reports a dropped link and refuses further writes", async () => {
    const { transport, drop } = await connected({ 0xffe0: [single()] });
    const reasons: string[] = [];
    transport.onDisconnect((reason) => reasons.push(reason));
    drop();
    expect(reasons).toEqual(["Bluetooth connection lost"]);
    expect(transport.isConnected()).toBe(false);
    await expect(transport.write("0100\r")).rejects.toThrow(DisconnectedError);
  });

  it("does not report its own disconnect as a drop", async () => {
    const { transport, drop, server } = await connected({ 0xffe0: [single()] });
    const reasons: string[] = [];
    transport.onDisconnect((reason) => reasons.push(reason));
    await transport.disconnect();
    drop();
    expect(server.disconnect).toHaveBeenCalled();
    expect(reasons).toEqual([]);
    expect(transport.isConnected()).toBe(false);
  });
});
