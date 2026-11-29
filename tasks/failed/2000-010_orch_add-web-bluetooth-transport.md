# Add the Web Bluetooth transport
Size: L

## Why
PLAN.md §8.11. The live demo needs the old Android phone to talk to a BLE ELM327 adapter from Chrome.
Read only PLAN.md §8.1 and §8.11.

## Read first
- `src/lib/obd/transport.ts`: the `ObdTransport` interface you implement.
- `src/lib/obd/errors.ts`: use `AdapterNotFoundError` and `DisconnectedError` from here.

## What to change
Create `src/lib/obd/transports/webbluetooth.ts`. Do not add any npm package (no `@types/web-bluetooth`).
Instead, export these minimal structural types and use only them:

```ts
export interface BleCharacteristic {
  readonly uuid: string;
  readonly properties: { readonly notify: boolean; readonly indicate: boolean; readonly write: boolean; readonly writeWithoutResponse: boolean };
  readonly value?: DataView | null;          // holds the latest notification
  startNotifications(): Promise<unknown>;
  addEventListener(type: "characteristicvaluechanged", listener: () => void): void;
  writeValue(data: Uint8Array): Promise<void>;
  writeValueWithoutResponse?(data: Uint8Array): Promise<void>;
}
export interface BleService { readonly uuid: string; getCharacteristics(): Promise<BleCharacteristic[]> }
export interface BleServer { readonly connected: boolean; getPrimaryService(uuid: number | string): Promise<BleService>; disconnect(): void }
export interface BleDevice { readonly name?: string; readonly gatt?: { connect(): Promise<BleServer> }; addEventListener(type: "gattserverdisconnected", listener: () => void): void }
export interface BluetoothLike { requestDevice(options: { acceptAllDevices: boolean; optionalServices: Array<number | string> }): Promise<BleDevice> }
```

Also export:

1. `DEFAULT_BLE_SERVICES = [0xfff0, 0xffe0, 0x18f0]`.
2. `isWebBluetoothSupported(nav: unknown = globalThis.navigator): boolean`: true only when `nav.bluetooth.requestDevice`
   is a function. Must not throw for `undefined` or `{}`.
3. `class WebBluetoothTransport implements ObdTransport` with `kind = "webbluetooth"` and
   `constructor(opts: { bluetooth?: BluetoothLike; services?: Array<number | string> } = {})`.
   `bluetooth` defaults to `navigator.bluetooth` (read it inside `connect()`, not at import time), `services` to `DEFAULT_BLE_SERVICES`.
   - `connect()`: call `requestDevice({ acceptAllDevices: true, optionalServices: services })` first (Chrome needs the
     user's tap). Then `device.gatt.connect()`. Try each service in order with `getPrimaryService`; skip ones that reject.
     In the first service found, pick the notify characteristic (first with `notify || indicate`) and the write
     characteristic (first with `writeWithoutResponse || write`); they may be the same one. If no service matches or a
     characteristic is missing, call `server.disconnect()` and throw `AdapterNotFoundError` with the message
     "No OBD adapter found on this device. If your adapter uses another Bluetooth service, add its UUID to OBD_BLE_EXTRA_SERVICES."
     Then `startNotifications()` and listen for `characteristicvaluechanged`: decode `characteristic.value` with
     `new TextDecoder("ascii")` and pass the text to every `onData` listener. Listen for `gattserverdisconnected`.
   - `write(ascii)`: if not connected, reject with `DisconnectedError`. Encode with `TextEncoder` and send chunks of at
     most 20 bytes, in order, awaiting each. Use `writeValueWithoutResponse` when the characteristic has
     `properties.writeWithoutResponse` and the method exists, otherwise `writeValue`.
   - `onData(cb)` / `onDisconnect(cb)`: add the listener and return a function that removes it.
   - When `gattserverdisconnected` fires on its own: mark disconnected and call every `onDisconnect` listener with
     `"Bluetooth connection lost"`.
   - `disconnect()`: mark disconnected and call `server.disconnect()`. Do **not** call the `onDisconnect` listeners,
     even if the device fires `gattserverdisconnected` afterwards.
   - `isConnected()`.

Create `tests/unit/obd/webbluetooth.test.ts` with a fake `BluetoothLike` built from plain objects (no real
`navigator`). Cover each of these with its own `it(...)`:
1. `isWebBluetoothSupported(undefined)`, `({})` are false; `({ bluetooth: { requestDevice: () => {} } })` is true.
2. Service `0xfff0` rejects, `0xffe0` has one characteristic with `notify` and `writeWithoutResponse`: `connect()`
   resolves and `write("0100\r")` calls `writeValueWithoutResponse` once with the bytes of `"0100\r"`.
3. Service `0xfff0` has `FFF1` (notify only) and `FFF2` (write only, no `writeValueWithoutResponse`): `write` uses `writeValue` on `FFF2`.
4. Writing a 45-character string sends 3 chunks of 20, 20 and 5 bytes, in order.
5. Setting the notify characteristic's `value` to a `DataView` of `"41 00\r"` and firing its listener delivers `"41 00\r"` to `onData`.
6. No candidate service → `connect()` rejects with `AdapterNotFoundError`.
7. Firing `gattserverdisconnected` calls `onDisconnect`, `isConnected()` becomes false, and `write` rejects with `DisconnectedError`.
8. `disconnect()` makes `isConnected()` false and does not call `onDisconnect`, even when the fake fires `gattserverdisconnected` afterwards.
9. An unsubscribed `onData` listener receives nothing.

## Done when
- `npm run check` passes, including the 9 tests above.
- Only `src/lib/obd/transports/webbluetooth.ts` and `tests/unit/obd/webbluetooth.test.ts` are added. No other file changes.

## Claimed
By `desktop` at 2026-11-28 23:39.

## Result
Code is on `task/2000-010_orch_add-web-bluetooth-transport_233911`. Worker: `desktop`.

```

up to date in 676ms

> trade-in-truth@0.1.0 check
> npm run typecheck && npm run lint && npm run test


> trade-in-truth@0.1.0 typecheck
> tsc --noEmit

src/lib/obd/transports/webbluetooth.ts(196,5): error TS2322: Type 'Promise<unknown>' is not assignable to type 'Promise<void>'.
  Type 'unknown' is not assignable to type 'void'.
tests/unit/obd/webbluetooth.test.ts(113,44): error TS2339: Property 'properties' does not exist on type 'object'.
tests/unit/obd/webbluetooth.test.ts(114,43): error TS2339: Property 'properties' does not exist on type 'object'.
check failed: npm run check

```

End of the Cline output:

```
0m[2m core[0m[2m issue[0m[2m is[0m[2m that[0m[2m the[0m[2m adapter[0m[2m only[0m[2m supports[0m[2m the[0m[2m first[0m[2m service[0m[2m,[0m[2m which[0m[2m works[0m[2m fine[0m[2m,[0m[2m but[0m[2m the[0m[2m extra[0m[2m cru[0m[2mft[0m[2m needs[0m[2m to[0m[2m be[0m[2m cleaned[0m[2m up[0m[2m.[0m[2m

I[0m[2m should[0m[2m rewrite[0m[2m the[0m[2m whole[0m[2m test[0m[2m file[0m[2m from[0m[2m scratch[0m[2m with[0m[2m a[0m[2m cleaner[0m[2m structure[0m[2m.[0m[2m For[0m[2m the[0m[2m `[0m[2mdisconnect[0m[2m`[0m[2m method[0m[2m,[0m[2m I[0m[2m'll[0m[2m just[0m[2m have[0m[2m it[0m[2m increment[0m[2m a[0m[2m counter[0m[2m to[0m[2m track[0m[2m calls[0m[2m rather[0m[2m than[0m[2m the[0m[2m complex[0m[2m approach[0m[2m I[0m[2m was[0m[2m using[0m[2m.[0m
That draft got messy. Let me rewrite the test file cleanly from scratch:
[36m[editor][0m {"new_text":"// Web Bluetooth transport (PLAN.md §8.1, §8...
   [90m⎿ [0m[2m{"query":"edit:C:\\Users\\Anthony\\bot-clone\\tests\\unit\\obd\\webbluetooth.test.ts","result":"E...[0m
[31merror:[0m no user query found in messages
```
