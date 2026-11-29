"use client";

import { ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { inputClass, labelClass, PageShell, Panel, Row, Rows } from "@/components/ui";

const STORAGE_KEY = "device-model";

type UserAgentData = { getHighEntropyValues(hints: string[]): Promise<{ model?: string }> };

export default function SettingsPage() {
  const [model, setModel] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function detect() {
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

  return (
    <PageShell title="This device" back={{ href: "/", label: "Home" }}>
      <section className="rounded-lg border border-separator bg-surface p-5 shadow-card">
        <p className="text-[15px] text-muted">This scanner is running on a</p>
        <p className="font-silkscreen mt-2 break-words text-2xl text-peach [text-shadow:2px_2px_0_var(--pink)]">{model || "second-hand device"}</p>
        <p className="mt-2 font-semibold">Welcome to its afterlife.</p>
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

      <Panel title="Reports" flush>
        <Rows>
          <Row
            href="/verify"
            icon={<ShieldCheck size={22} aria-hidden className="text-ok" />}
            label="Check a report copy"
            detail="See whether a downloaded report changed after signing."
          />
        </Rows>
      </Panel>
    </PageShell>
  );
}
