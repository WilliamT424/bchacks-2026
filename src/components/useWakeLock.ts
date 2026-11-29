"use client";
// Keeps the screen on while `active` is true (issue #33). If the phone sleeps mid-scan, the Bluetooth
// link can drop. Browsers without the Screen Wake Lock API, or that refuse the request (low battery,
// not https), simply carry on: the scan never depends on it.
import { useEffect } from "react";

export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || typeof navigator === "undefined" || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let stopped = false;

    const acquire = async () => {
      if (stopped || document.visibilityState !== "visible" || (lock && !lock.released)) return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (stopped) await next.release();
        else lock = next;
      } catch {
        // Not allowed right now; the scan works without it.
      }
    };

    // The browser drops the lock whenever the page is hidden, so ask again when it comes back.
    const onVisible = () => void acquire();
    document.addEventListener("visibilitychange", onVisible);
    void acquire();

    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", onVisible);
      if (lock && !lock.released) void lock.release().catch(() => {});
      lock = null;
    };
  }, [active]);
}
