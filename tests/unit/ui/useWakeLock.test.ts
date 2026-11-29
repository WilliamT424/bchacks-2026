import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useWakeLock } from "@/components/useWakeLock";

type FakeSentinel = { released: boolean; release: ReturnType<typeof vi.fn> };

function installWakeLock() {
  const locks: FakeSentinel[] = [];
  const request = vi.fn(async () => {
    const lock: FakeSentinel = { released: false, release: vi.fn(async () => void (lock.released = true)) };
    locks.push(lock);
    return lock;
  });
  Object.defineProperty(navigator, "wakeLock", { value: { request }, configurable: true });
  return { request, locks };
}

function setVisibility(state: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));
}

afterEach(() => {
  Reflect.deleteProperty(navigator, "wakeLock");
  Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
});

describe("useWakeLock", () => {
  it("requests a screen lock while active and releases it when the scan ends", async () => {
    const { request, locks } = installWakeLock();
    const { rerender } = renderHook(({ on }) => useWakeLock(on), { initialProps: { on: true } });
    await act(async () => {});
    expect(request).toHaveBeenCalledWith("screen");
    rerender({ on: false });
    expect(locks[0].release).toHaveBeenCalled();
  });

  it("releases the lock when the page is left", async () => {
    const { locks } = installWakeLock();
    const { unmount } = renderHook(() => useWakeLock(true));
    await act(async () => {});
    unmount();
    expect(locks[0].released).toBe(true);
  });

  it("asks again when the page becomes visible", async () => {
    const { request, locks } = installWakeLock();
    renderHook(() => useWakeLock(true));
    await act(async () => {});
    locks[0].released = true; // the browser drops it when the page is hidden
    await act(async () => setVisibility("hidden"));
    expect(request).toHaveBeenCalledTimes(1);
    await act(async () => setVisibility("visible"));
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("does nothing when inactive", async () => {
    const { request } = installWakeLock();
    renderHook(() => useWakeLock(false));
    await act(async () => {});
    expect(request).not.toHaveBeenCalled();
  });

  it("works without the API and when the request is refused", async () => {
    expect(() => renderHook(() => useWakeLock(true))).not.toThrow();
    const { request } = installWakeLock();
    request.mockRejectedValueOnce(new DOMException("denied", "NotAllowedError"));
    renderHook(() => useWakeLock(true));
    await act(async () => {});
    expect(request).toHaveBeenCalledTimes(1);
  });
});
