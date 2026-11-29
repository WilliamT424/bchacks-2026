"use client";
// Runs on every screen of a kiosk (issue #119): goes back to the start after a report is handed over, keeps the
// screen on while the phone is charging, and dims it when nobody has touched it for a while.
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { closeAppraisal, HANDED_OVER, isClosed, useKiosk } from "./kiosk";
import { secondaryButton } from "./ui";
import { useWakeLock } from "./useWakeLock";

export const RETURN_SECONDS = 45;
export const DIM_AFTER_MS = 2 * 60_000;

type Battery = EventTarget & { charging: boolean };

export function KioskGuard() {
  const kiosk = useKiosk() === true;
  const pathname = usePathname();
  const [charging, setCharging] = useState(false);
  const [dim, setDim] = useState(false);
  // Seconds left before going back to the start; null when no countdown is running.
  const [left, setLeft] = useState<number | null>(null);

  // The screen the hand-over happened on: the countdown may end elsewhere, such as the verify page.
  const handedOverOn = useRef("");

  useWakeLock(kiosk && charging);

  useEffect(() => {
    if (kiosk && isClosed(pathname)) window.location.replace("/");
  }, [kiosk, pathname]);

  useEffect(() => {
    // Browsers without the Battery API can't tell, so the screen is left to the phone's own settings.
    const getBattery = (navigator as Navigator & { getBattery?: () => Promise<Battery> }).getBattery;
    if (!kiosk || !getBattery) return;
    let battery: Battery | null = null;
    let stopped = false;
    const update = () => setCharging(battery?.charging ?? false);
    getBattery.call(navigator).then(
      (found) => {
        if (stopped) return;
        battery = found;
        found.addEventListener("chargingchange", update);
        update();
      },
      () => {},
    );
    return () => {
      stopped = true;
      battery?.removeEventListener("chargingchange", update);
    };
  }, [kiosk]);

  useEffect(() => {
    if (!kiosk) return;
    let timer = setTimeout(() => setDim(true), DIM_AFTER_MS);
    const touched = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setDim(true), DIM_AFTER_MS);
    };
    const events = ["pointerdown", "keydown", "scroll"] as const;
    events.forEach((name) => window.addEventListener(name, touched, { passive: true }));
    return () => {
      clearTimeout(timer);
      events.forEach((name) => window.removeEventListener(name, touched));
      setDim(false);
    };
  }, [kiosk]);

  useEffect(() => {
    if (!kiosk) return;
    const start = () => {
      handedOverOn.current = window.location.pathname;
      setLeft(RETURN_SECONDS);
    };
    window.addEventListener(HANDED_OVER, start);
    return () => window.removeEventListener(HANDED_OVER, start);
  }, [kiosk]);

  useEffect(() => {
    if (!kiosk || pathname === "/") return setLeft(null);
    if (left === null) return;
    if (left <= 0) {
      // A full load, so nothing about the last customer stays in memory.
      closeAppraisal(handedOverOn.current);
      window.location.replace("/");
      return;
    }
    const timer = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(timer);
  }, [kiosk, left, pathname]);

  if (!kiosk) return null;
  return (
    <>
      {left !== null && (
        <div className="fixed inset-x-0 top-0 z-50 px-4 pt-[max(8px,env(safe-area-inset-top))] print:hidden">
          <div className="mx-auto flex max-w-[720px] items-center gap-3 rounded-lg bg-surface-2 p-3 shadow-lg">
            <p role="timer" className="tnum min-w-0 flex-1 text-[15px] leading-5">
              Back to the start in {left} s
            </p>
            <button type="button" onClick={() => setLeft(RETURN_SECONDS)} className={secondaryButton}>
              More time
            </button>
          </div>
        </div>
      )}
      {dim && (
        // The first tap only wakes the screen.
        <button type="button" aria-label="Wake the screen" onClick={() => setDim(false)} className="fixed inset-0 z-[60] bg-black/85 print:hidden" />
      )}
    </>
  );
}
