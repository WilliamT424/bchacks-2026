"use client";

// Saves the report page as a PDF through the browser's own print dialog, which every phone can open
// afterwards. The saved copy carries a QR code, because only the live page can check the signature.
import { FileDown } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { primaryButton } from "./ui";

export function SaveAsPdf({ reportId }: { reportId: string }) {
  const [qr, setQr] = useState<{ url: string; src: string } | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const url = `${window.location.origin}/verify/${encodeURIComponent(reportId)}`;
    QRCode.toDataURL(url, { width: 480, margin: 2 })
      .then((src) => setQr({ url, src }))
      .catch(() => setQr({ url, src: "" }));
  }, [reportId]);

  // "?print=1" opens the print dialog straight away, once the QR code is on the page.
  useEffect(() => {
    const here = new URL(window.location.href);
    if (!ready || !here.searchParams.has("print")) return;
    here.searchParams.delete("print");
    window.history.replaceState(null, "", here);
    window.print();
  }, [ready]);

  return (
    <>
      <button type="button" onClick={() => window.print()} className={`${primaryButton} w-full print:hidden`}>
        <FileDown size={20} aria-hidden />
        Save as PDF
      </button>
      {qr && (
        <div className="hidden break-inside-avoid border-t border-separator pt-4 print:block">
          {qr.src && (
            // eslint-disable-next-line @next/next/no-img-element -- a data URL generated on the device
            <img src={qr.src} alt="QR code for the live report check" width={160} height={160} onLoad={() => setReady(true)} />
          )}
          <p className="mt-2 text-[15px] font-semibold">A saved or printed copy can be edited. Scan the code to check the original report.</p>
          <p className="mt-1 break-all font-mono-code text-[13px] text-muted">{qr.url}</p>
        </div>
      )}
    </>
  );
}
