// The Bluetooth scan screen keeps the finished scan until the upload works (#35). The adapter and the
// scan itself are faked: no Bluetooth here.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BluetoothScan } from "@/app/appraisal/[id]/scan/BluetoothScan";
import { keptScan } from "@/components/unsavedScan";
import { heroScan } from "../../helpers/fixtures";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useParams: () => ({ id: "a" }), useRouter: () => ({ replace }) }));
vi.mock("@/lib/obd/transports/webbluetooth", () => ({
  DEFAULT_BLE_SERVICES: [],
  isWebBluetoothSupported: () => true,
  WebBluetoothTransport: class {
    async connect() {}
    async disconnect() {}
  },
}));
vi.mock("@/lib/scan/orchestrator", () => ({ runScan: async () => heroScan, ScanFailedError: class extends Error {} }));

const offline = globalThis.fetch;
let uploadWorks = false;

beforeEach(() => {
  Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
  globalThis.fetch = async (input, init) => {
    if (init?.method === "PUT" && String(input).endsWith("/scan") && !uploadWorks) throw new TypeError("offline");
    return Response.json({ userOdometerKm: 180_890, scan: null });
  };
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  globalThis.fetch = offline;
});

describe("BluetoothScan upload failure (#35)", () => {
  it("keeps the scan, and deletes the copy once Try again uploads it", async () => {
    render(<BluetoothScan extraServices={[]} />);
    fireEvent.click(await screen.findByRole("button", { name: "CHOOSE ADAPTER" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Can't reach the server.");
    expect(keptScan("a")).toEqual(heroScan);

    uploadWorks = true;
    fireEvent.click(screen.getByRole("button", { name: "TRY AGAIN" }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/appraisal/a/findings"));
    expect(keptScan("a")).toBeNull();
  });
});
