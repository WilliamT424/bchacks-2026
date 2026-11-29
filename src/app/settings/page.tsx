"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PageShell, Panel, secondaryButton } from "@/components/ui";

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
    <PageShell eyebrow="SETTINGS" title="THIS DEVICE" back={{ href: "/", label: "HOME" }}>
      <Panel className="border-[var(--peach)]">
        <p className="text-sm text-[var(--text-muted)]">This scanner is running on a</p>
        <p className="font-silkscreen mt-2 break-words text-2xl text-[var(--peach)]">{model || "second-hand device"}</p>
        <p className="mt-2">Welcome to its afterlife.</p>
        <label htmlFor="model" className="mt-5 block text-sm font-semibold">
          Phone model
        </label>
        <input
          id="model"
          value={model}
          onChange={(event) => change(event.target.value)}
          placeholder="e.g. Pixel 3a"
          maxLength={60}
          className="mt-2 min-h-12 w-full border border-[var(--border)] bg-[var(--bg)] px-4"
        />
      </Panel>
      <Link href="/verify" className={secondaryButton}>
        CHECK A REPORT COPY
      </Link>
    </PageShell>
  );
}
