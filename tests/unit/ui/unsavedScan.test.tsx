import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UnsavedScanOffer } from "@/components/UnsavedScanOffer";
import { dropScan, keepScan, keptScan } from "@/components/unsavedScan";
import { heroScan } from "../../helpers/fixtures";

const offline = globalThis.fetch;

type Call = { method: string; url: string; body: unknown };

// A fake server holding one appraisal. `online: false` behaves like a cut connection.
function fakeServer({ savedScan = null as typeof heroScan | null, online = true, userOdometerKm = 200_000 } = {}) {
  const server = { online, calls: [] as Call[] };
  globalThis.fetch = async (input, init) => {
    if (!server.online) throw new TypeError("offline");
    const method = init?.method ?? "GET";
    server.calls.push({ method, url: String(input), body: init?.body ? JSON.parse(String(init.body)) : null });
    return Response.json(method === "GET" ? { scan: savedScan, userOdometerKm } : {});
  };
  return server;
}

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  globalThis.fetch = offline;
  vi.restoreAllMocks();
});

describe("kept scan storage (#35)", () => {
  it("stores one scan per appraisal until it is dropped", () => {
    keepScan("a", heroScan);
    expect(keptScan("a")).toEqual(heroScan);
    expect(keptScan("b")).toBeNull();
    dropScan("a");
    expect(keptScan("a")).toBeNull();
  });

  it("ignores a damaged copy", () => {
    window.localStorage.setItem("tradein.unsavedScan.a", "{not json");
    expect(keptScan("a")).toBeNull();
  });

  it("does not throw when the phone's storage is full", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    expect(() => keepScan("a", heroScan)).not.toThrow();
  });
});

describe("UnsavedScanOffer (#35)", () => {
  it("uploads the kept scan with the current odometer, then forgets it", async () => {
    keepScan("a", heroScan);
    const server = fakeServer();
    const onUploaded = vi.fn();
    render(<UnsavedScanOffer appraisalId="a" onUploaded={onUploaded} />);

    fireEvent.click(await screen.findByRole("button", { name: "UPLOAD SCAN" }));
    await waitFor(() => expect(onUploaded).toHaveBeenCalled());

    const put = server.calls.find((call) => call.method === "PUT")!;
    expect(put.url).toBe("/api/appraisals/a/scan");
    expect(put.body).toMatchObject({ finishedAt: heroScan.finishedAt, odometer: { userKm: 200_000 } });
    expect(keptScan("a")).toBeNull();
  });

  it("keeps the scan while the connection is still down", async () => {
    keepScan("a", heroScan);
    fakeServer({ online: false });
    render(<UnsavedScanOffer appraisalId="a" onUploaded={() => {}} />);

    fireEvent.click(await screen.findByRole("button", { name: "UPLOAD SCAN" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Can't reach the server.");
    expect(keptScan("a")).not.toBeNull();
  });

  it("drops a copy the server already has", async () => {
    keepScan("a", heroScan);
    fakeServer({ savedScan: heroScan });
    render(<UnsavedScanOffer appraisalId="a" onUploaded={() => {}} />);

    await waitFor(() => expect(keptScan("a")).toBeNull());
    expect(screen.queryByRole("button", { name: "UPLOAD SCAN" })).toBeNull();
  });

  it("deletes on Discard only after confirming", async () => {
    keepScan("a", heroScan);
    fakeServer();
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    render(<UnsavedScanOffer appraisalId="a" onUploaded={() => {}} />);

    const discard = await screen.findByRole("button", { name: "DISCARD" });
    fireEvent.click(discard);
    expect(keptScan("a")).not.toBeNull();
    fireEvent.click(discard);
    expect(keptScan("a")).toBeNull();
    expect(confirm).toHaveBeenCalledTimes(2);
  });
});
