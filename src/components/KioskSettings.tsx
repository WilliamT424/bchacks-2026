"use client";
// The switch for kiosk mode. Both directions need the PIN, so it is only offered when the server has one.
import { useEffect, useState } from "react";
import { api } from "./api";
import { setKiosk, useKiosk } from "./kiosk";
import { PinForm } from "./PinForm";
import { Panel, secondaryButton } from "./ui";

export function KioskSettings() {
  const kiosk = useKiosk();
  const [pinSet, setPinSet] = useState<boolean | null>(null);

  useEffect(() => {
    api<{ required: boolean }>("/pin").then((r) => setPinSet(r.required), () => setPinSet(false));
  }, []);

  return (
    <Panel title="Kiosk mode" note="Turns this phone into a service-desk scanner: one Start check-in button and no appraisal history.">
      {kiosk ? (
        // Reaching this screen on a kiosk already took the PIN (see the settings page).
        <button type="button" onClick={() => setKiosk(false)} className={`${secondaryButton} w-full`}>
          Turn off kiosk mode
        </button>
      ) : pinSet ? (
        <PinForm submitLabel="Turn on kiosk mode" onPin={() => setKiosk(true)} />
      ) : (
        <p className="text-[15px] leading-5 text-muted">
          {pinSet === null ? "Checking for a PIN…" : "Set APP_PIN on the server first. Without a PIN, anyone could leave kiosk mode."}
        </p>
      )}
    </Panel>
  );
}
