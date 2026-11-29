"use client";
// The "Copy for your listing" row (issue #113): the phone's share menu where there is one, the clipboard otherwise.
import { Check, Megaphone } from "lucide-react";
import { useState } from "react";
import { listingSummary } from "@/lib/report/listing";
import { SignedReportPayloadSchema } from "@/lib/report/payload";

export function ListingCopy({ payload, url, className, iconClassName }: { payload: unknown; url: string; className: string; iconClassName: string }) {
  const [copied, setCopied] = useState(false);
  // Shown only when neither sharing nor the clipboard works, so the text can be copied by hand.
  const [manual, setManual] = useState("");
  const report = SignedReportPayloadSchema.safeParse(payload);
  if (!report.success) return null;

  async function send(text: string) {
    setCopied(false);
    setManual("");
    if (navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch (err) {
        if ((err as Error).name === "AbortError") return; // the share menu was closed
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setManual(text); // no clipboard over plain http
    }
  }

  return (
    <>
      <button type="button" onClick={() => send(listingSummary(report.data, url))} className={className}>
        <span className={iconClassName}>{copied ? <Check size={22} aria-hidden /> : <Megaphone size={22} aria-hidden />}</span>
        <span aria-live="polite">{copied ? "Listing text copied" : "Copy for your listing"}</span>
      </button>
      {manual && (
        <div role="alert" className="px-4 pb-3 text-[13px] leading-[18px]">
          <p className="text-warn">Couldn&apos;t copy here. Press and hold the text below to copy it.</p>
          <p className="mt-1 select-all whitespace-pre-line break-words text-muted">{manual}</p>
        </div>
      )}
    </>
  );
}
