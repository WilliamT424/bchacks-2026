"use client";
// The kiosk's start screen: one button and whether the phone can talk to the adapter. No history, no names.
import { Bluetooth, Lock, ScanLine } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { APP_NAME } from "@/lib/brand";
import { isWebBluetoothSupported } from "@/lib/obd/transports/webbluetooth";
import { PinForm } from "./PinForm";
import { primaryButton, Spinner } from "./ui";

export function KioskHome() {
  const router = useRouter();
  const [adapter, setAdapter] = useState("Checking Bluetooth…");
  const [starting, setStarting] = useState(false);
  // The dealer cookie lasts 12 hours; after that a member of staff has to enter the PIN again.
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    setAdapter(
      window.isSecureContext && isWebBluetoothSupported()
        ? "Bluetooth ready. The adapter connects at the scan step."
        : "Bluetooth is not available here. Ask a member of staff.",
    );
  }, []);

  async function start() {
    setStarting(true);
    // Fullscreen needs a tap to start. A browser that refuses still works.
    void document.documentElement.requestFullscreen?.().catch(() => {});
    // Only the status matters here: the list itself is never shown.
    const response = await fetch("/api/appraisals", { cache: "no-store" }).catch(() => null);
    if (response?.status === 401) {
      setLocked(true);
      setStarting(false);
      return;
    }
    router.push("/appraisal/new");
  }

  return (
    <main id="main" className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-6 px-5 text-center">
      <h1 className="text-large-title text-display">{APP_NAME}</h1>
      {locked ? (
        <div className="w-full">
          <p className="mb-4 text-[17px] text-muted">Ask a member of staff to enter the PIN.</p>
          <PinForm submitLabel="Unlock" onPin={() => setLocked(false)} />
        </div>
      ) : (
        <button type="button" onClick={start} disabled={starting} className={`${primaryButton} min-h-24 w-full text-[22px]`}>
          {starting ? <Spinner /> : <ScanLine size={28} aria-hidden />}
          Start check-in
        </button>
      )}
      <p className="flex items-start gap-2 text-left text-[15px] leading-5 text-muted">
        <Bluetooth size={18} aria-hidden className="mt-px shrink-0" />
        {adapter}
      </p>
      <Link href="/settings" className="flex min-h-11 items-center gap-2 text-[15px] text-muted">
        <Lock size={16} aria-hidden />
        Staff
      </Link>
    </main>
  );
}
