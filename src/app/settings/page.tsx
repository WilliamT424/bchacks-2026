"use client";

import { Bluetooth, BookOpen, Lock, ShieldCheck, Smartphone } from "lucide-react";
import { useEffect, useState } from "react";
import { useKiosk } from "@/components/kiosk";
import { KioskSettings } from "@/components/KioskSettings";
import { PinForm } from "@/components/PinForm";
import { IconTile, inputClass, labelClass, PageShell, Panel, Row, Rows } from "@/components/ui";
import { APP_NAME } from "@/lib/brand";
import { isWebBluetoothSupported } from "@/lib/obd/transports/webbluetooth";

const STORAGE_KEY = "device-model";

type UserAgentData = { getHighEntropyValues(hints: string[]): Promise<{ model?: string }> };

// What the scan screen needs from the browser: a secure page and Web Bluetooth.
function bluetoothStatus(): string {
  if (!window.isSecureContext) return "Needs HTTPS";
  return isWebBluetoothSupported() ? "Available" : "Not in this browser";
}

export default function SettingsPage() {
  const kiosk = useKiosk();
  // On a kiosk the settings stay behind the PIN, again on every visit.
  const [unlocked, setUnlocked] = useState(false);
  const [model, setModel] = useState("");
  const [bluetooth, setBluetooth] = useState("Checking…");

  useEffect(() => {
    let cancelled = false;
    async function detect() {
      if (!cancelled) setBluetooth(bluetoothStatus());
      let found = "";
      try {
        found = localStorage.getItem(STORAGE_KEY) ?? "";
        if (!found) {
          const uaData = (navigator as Navigator & { userAgentData?: UserAgentData }).userAgentData;
          found = (await uaData?.getHighEntropyValues(["model"]))?.model ?? "";
        }
      } catch {
        // storage or device hints blocked: the field below still works
      }
      if (!cancelled && found) setModel(found);
    }
    detect();
    return () => {
      cancelled = true;
    };
  }, []);

  function change(value: string) {
    setModel(value);
    try {
      localStorage.setItem(STORAGE_KEY, value);
    } catch {
      // not saved on this device
    }
  }

  useEffect(() => {
    if (kiosk === false) setUnlocked(true);
  }, [kiosk]);

  if (kiosk === null || (kiosk && !unlocked)) {
    return (
      <PageShell title="Settings" back={{ href: "/", label: "Home" }}>
        {kiosk && (
          <Panel title="Staff only" note="Kiosk mode is on. Enter the PIN to open settings.">
            <PinForm submitLabel="Open settings" onPin={() => setUnlocked(true)} />
          </Panel>
        )}
      </PageShell>
    );
  }

  return (
    <PageShell title="Settings" back={{ href: "/", label: "Home" }}>
      {/* The device, like the header of Settings → General → About. */}
      <section aria-labelledby="device-name" className="flex flex-col items-center rounded-lg bg-surface px-5 pb-6 pt-7 text-center">
        <span aria-hidden className="flex h-[72px] w-[72px] items-center justify-center rounded-[20px] bg-surface-3 text-fg">
          <Smartphone size={44} strokeWidth={1.5} />
        </span>
        <p className="mt-4 text-[15px] leading-5 text-muted">{APP_NAME} is running on a</p>
        <h2 id="device-name" className="mt-0.5 max-w-full break-words text-title2">
          {model || "second-hand device"}
        </h2>
        <p className="mt-1 text-[15px] leading-5 text-muted">Welcome to its afterlife.</p>
      </section>

      <Panel title="Phone model" note="Detected where the browser allows it. Saved on this device only.">
        <label htmlFor="model" className={`${labelClass} sr-only`}>
          Phone model
        </label>
        <input
          id="model"
          name="model"
          value={model}
          onChange={(event) => change(event.target.value)}
          placeholder="e.g. Pixel 3a"
          maxLength={60}
          autoComplete="off"
          spellCheck={false}
          className={inputClass}
        />
      </Panel>

      <Panel title="Scanner" flush>
        <Rows icons>
          <Row
            icon={
              <IconTile>
                <Bluetooth size={18} aria-hidden />
              </IconTile>
            }
            label="Bluetooth"
            value={bluetooth}
          />
          <Row
            icon={
              <IconTile color="var(--surface-3)">
                <Lock size={17} aria-hidden />
              </IconTile>
            }
            label="Car access"
            value="Read-only"
          />
        </Rows>
      </Panel>

      <KioskSettings />

      <Panel title="Reference" flush>
        <Rows icons>
          <Row
            href="/reference"
            icon={
              <IconTile color="var(--surface-3)">
                <BookOpen size={18} aria-hidden />
              </IconTile>
            }
            label="Fault code reference"
            detail="Codes and self-tests. Opens without a connection once saved."
          />
        </Rows>
      </Panel>

      <Panel title="Reports" flush>
        <Rows icons>
          <Row
            href="/verify"
            icon={
              <IconTile color="var(--ok)">
                <ShieldCheck size={18} aria-hidden />
              </IconTile>
            }
            label="Check a report copy"
            detail="See whether a downloaded report changed after signing."
          />
        </Rows>
      </Panel>
    </PageShell>
  );
}
