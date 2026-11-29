// Web Bluetooth transport (PLAN.md §8.1, §8.11) tested against a fake BLE stack — no browser, no network.
import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_BLE_SERVICES,
  isWebBluetoothSupported,
  WebBluetoothTransport,
} from "../../../src/lib/obd/transports/webbluetooth";
import { AdapterNotFoundError, DisconnectedError } from "../../../src/lib/obd/errors";

type Properties = { notify: boolean; indicate: boolean; write: boolean; writeWithoutResponse: boolean };

function makeChar(
  uuid: string,
  props: Partial<Properties>,
  withWriteWithoutResponse = false,
): {
  char: object;
  emitValue: (text: string) => void;
  writes: Array<{ method: "write" | "writeWithoutResponse"; bytes: string }>;
  startedNotifications: () => number;
} {
  const listeners: Array<() => void> = [];
  const state: {
    value: Uint8Array | null;
    writes: Array<{ method: "write" | "writeWithoutResponse"; bytes: string }>;
    starts: number;
  } = { value: null, writes: [], starts: 0 };

  const char: Record<string, unknown> = {
    uuid,
    properties: {
      notify: false,
      indicate: false,
      write: false,
      writeWithoutResponse: false,
      ...props,
    },
    get value() {
      return state.value;
    },
    async startNotifications() {
      state.starts++;
    },
    addEventListener(_type: "characteristicvaluechanged", listener: () => void) {
      listeners.push(listener);
    },
    async writeValue(data: Uint8Array) {
      state.writes.push({ method: "write", bytes: new TextDecoder().decode(data) });
    },
  };
  if (withWriteWithoutResponse) {
    char.writeValueWithoutResponse = async (data: Uint8Array) => {
      state.writes.push({ method: "writeWithoutResponse", bytes: new TextDecoder().decode(data) });
    };
  }

  return {
    char,
    emitValue: (text: string) => {
      state.value = new TextEncoder().encode(text);
      for (const fn of listeners) fn();
    },
    writes: state.writes,
    startedNotifications: () => state.starts,
  };
}

function makeFakeAdapter(opts: {
  services?: Record<number | string, Array<{ props: Partial<Properties>; withWriteWithoutResponse?: boolean }>>;
} = {}) {
  const records = opts.services ?? {
    [0xfff0]: [{ props: { notify: true } }, { props: { write: true } }],
  };
  const disconnects: number[] = [];
  const deviceHandlers = new Map<string, Array<() => void>>();

  const requestDevice = vi.fn(async () => {
    const server = {
      connected: true,
      async getPrimaryService(uuid: number | string) {
        const specs = records[uuid];
        if (!specs) throw new Error(`No service ${uuid}`);
        const chars = specs.map((s, i) =>
          makeChar(`${uuid}-${i}`, s.props, s.withWriteWithoutResponse ?? false),
        );
        return { uuid, async getCharacteristics() { return chars; } };
      },
      disconnect() {
        disconnects.push(1);
      },
    };
    return {
      name: "ELM327-FAKE",
      gatt: { async connect() { return server; } },
      addEventListener(type: string, listener: () => void) {
        const existing = deviceHandlers.get(type) ?? [];
        existing.push(listener);
        deviceHandlers.set(type, existing);
      },
    };
  });

  const allChars = Object.values(records).flat().map((_, i) => i);
  void allChars;
  const firstService = Object.keys(records)[0];
  const firstChars = records[firstService].map((s, i) =>
    makeChar(`${firstService}-${i}`, s.props, s.withWriteWithoutResponse ?? false),
  );

  return {
    requestDevice,
    disconnects,
    notify: firstChars.find((c) => (c.char.properties as Properties).notify)!,
    write: firstChars.find((c) => (c.char.properties as Properties).write)!,
    dropConnection: () => {
      for (const fn of deviceHandlers.get("gattserverdisconnected") ?? []) fn();
    },
  };
}

