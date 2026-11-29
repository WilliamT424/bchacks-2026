"use client";

import { useEffect, useState } from "react";
import { QrCode } from "@/components/QrCode";
import { primaryButton } from "@/components/ui";

export function ReportActions() {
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
      {url && <QrCode text={url} label="QR code that opens this report" />}
      <button type="button" onClick={() => window.print()} className={`${primaryButton} print:hidden`}>
        PRINT / SAVE AS PDF
      </button>
    </div>
  );
}
