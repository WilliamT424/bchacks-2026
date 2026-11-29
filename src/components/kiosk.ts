"use client";
// Kiosk mode (issue #119): whether this phone is a service-desk scanner. Saved on the device, so it survives a
// reload. It limits what the screens show; the server's own protection is still APP_PIN.
import { useSyncExternalStore } from "react";
import { api } from "./api";

const KEY = "kiosk";
const CHANGED = "kiosk:changed";
// Sent after a report is signed or shared, so a kiosk can go back to its start screen.
export const HANDED_OVER = "kiosk:handed-over";

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === "on";
  } catch {
    return false; // storage blocked: kiosk mode can't be switched on here either
  }
}

// Appraisals already handed over, so Back can't bring the last customer's screens up again.
const CLOSED = "kiosk-closed";
const appraisalIn = (path: string) => /^\/appraisal\/([^/]+)\//.exec(path)?.[1];

function closedIds(): string[] {
  try {
    return JSON.parse(sessionStorage.getItem(CLOSED) ?? "[]") as string[];
  } catch {
    return [];
  }
}

export function closeAppraisal(path: string): void {
  const id = appraisalIn(path);
  if (id && id !== "new") sessionStorage.setItem(CLOSED, JSON.stringify([...closedIds(), id]));
}

export function isClosed(path: string): boolean {
  const id = appraisalIn(path);
  return id !== undefined && closedIds().includes(id);
}

export function setKiosk(on: boolean): void {
  if (on) localStorage.setItem(KEY, "on");
  else {
    localStorage.removeItem(KEY);
    sessionStorage.removeItem(CLOSED);
  }
  window.dispatchEvent(new Event(CHANGED));
}

function subscribe(listener: () => void) {
  window.addEventListener(CHANGED, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(CHANGED, listener);
    window.removeEventListener("storage", listener);
  };
}

/** null until the device has been asked (server render), so history never flashes up on a kiosk. */
export function useKiosk(): boolean | null {
  return useSyncExternalStore<boolean | null>(subscribe, read, () => null);
}

export function handedOver(): void {
  window.dispatchEvent(new Event(HANDED_OVER));
}

/** Asks the server to check the PIN; throws ApiFailure when it is wrong. Also renews the dealer cookie. */
export function checkPin(pin: string): Promise<unknown> {
  return api("/pin", "POST", { pin });
}
