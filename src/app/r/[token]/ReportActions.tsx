"use client";

import { Printer } from "lucide-react";
import { useEffect, useState } from "react";
import { QrCode } from "@/components/QrCode";
import { primaryButton } from "@/components/ui";

/** The QR code that opens this report on another phone, and on paper. Also opens every section before printing. */
export function ReportActions() {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    setUrl(window.location.href);
    // A closed section would be missing from the printed copy.
    const openAll = () => document.querySelectorAll("details").forEach((d) => (d.open = true));
    window.addEventListener("beforeprint", openAll);
    return () => window.removeEventListener("beforeprint", openAll);
  }, []);

  if (!url) return null;
  return (
    <section aria-label="Open on another phone" className="flex flex-col items-center gap-3 rounded-lg bg-surface px-4 py-6 text-center break-inside-avoid">
      {/* Dark on white so any phone camera can read it. */}
      <div className="rounded-md bg-white p-3 [&_img]:h-[200px] [&_img]:w-[200px]">
        <QrCode text={url} label="QR code that opens this report" />
      </div>
      <p className="max-w-xs text-[15px] leading-5 text-muted">Scan with a phone camera to open this report.</p>
    </section>
  );
}

/** The report's main action, for the bottom toolbar. */
export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className={`${primaryButton} print:hidden`}>
      <Printer size={20} aria-hidden />
      Print or save as PDF
    </button>
  );
}
