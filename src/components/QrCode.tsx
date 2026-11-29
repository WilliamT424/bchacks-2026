"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";

export function QrCode({ text, label }: { text: string; label: string }) {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(text, { width: 480, margin: 2 })
      .then((url) => !cancelled && setSrc(url))
      .catch(() => !cancelled && setSrc(null));
    return () => {
      cancelled = true;
    };
  }, [text]);

  if (!src) return null;
  // `block` drops the inline-image gap, so the white tile around it has even padding.
  // eslint-disable-next-line @next/next/no-img-element -- a data URL generated on the device
  return <img src={src} alt={label} width={240} height={240} className="block h-auto max-w-full bg-white" />;
}
