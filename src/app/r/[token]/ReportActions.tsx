"use client";

import { useEffect, useState } from "react";
import { QrCode } from "@/components/QrCode";
import { primaryButton } from "@/components/ui";

export function ReportActions({ printLabel = "PRINT / SAVE AS PDF", qrLabel = "QR code that opens this report" }: { printLabel?: string; qrLabel?: string }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    setUrl(window.location.href);
    // A closed section would be missing from the printed copy.
    const openAll = () => document.querySelectorAll("details").forEach((d) => (d.open = true));
    window.addEventListener("beforeprint", openAll);
    return () => window.removeEventListener("beforeprint", openAll);
  }, []);

  return (
    <div className="flex flex-col items-center gap-3">
      {url && <QrCode text={url} label={qrLabel} />}
      <button type="button" onClick={() => window.print()} className={`${primaryButton} print:hidden`}>
        {printLabel}
      </button>
    </div>
  );
}
