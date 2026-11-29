"use client";
// The before/after view on the verify page (?before=<reportId>, issue #115). The server checks both signatures.
import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import type { RepairProof } from "@/lib/report/repairProof";
import { api, asFailure } from "./api";
import { Notice, Panel, secondaryButton } from "./ui";

export function RepairProofPanel({ reportId, beforeId }: { reportId: string; beforeId: string }) {
  const [result, setResult] = useState<{ proof: RepairProof | null; message: string | null } | null>(null);
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);

  useEffect(() => {
    api<{ proof: RepairProof | null; message: string | null }>(
      `/reports/${encodeURIComponent(reportId)}/repair-proof?before=${encodeURIComponent(beforeId)}`,
    )
      .then(setResult)
      .catch((err) => setResult({ proof: null, message: asFailure(err).message }));
  }, [reportId, beforeId]);

  if (!result) return null;
  const { proof } = result;
  if (!proof) return <Notice tone="warn">{result.message}</Notice>;

  const date = new Date(proof.beforeScannedAt).toLocaleDateString(undefined, { dateStyle: "medium" });
  // The shared address leaves out ?from=, which is only the dealer's way back.
  const link = `${window.location.origin}/verify/${reportId}?before=${beforeId}`;

  return (
    <Panel
      title={`${proof.proven ? "Repair proof: compared" : "Compared"} with the signed scan of ${date}`}
      note="Both reports passed the signature check. This shows what the car's computer reported, not what work was done."
      flush
    >
      {proof.demo && <p className="px-4 pt-3 text-[15px] font-semibold text-warn">Demo data, not a real vehicle.</p>}
      <ul className="ios-rows">
        {proof.lines.map((line) => (
          <li key={line} className="px-4 py-3 text-[17px] leading-[22px]">
            {line}
          </li>
        ))}
      </ul>
      <div className="p-4 pt-2 print:hidden">
        <button
          type="button"
          onClick={() => navigator.clipboard.writeText(link).then(() => setCopied("yes"), () => setCopied("no"))}
          className={`${secondaryButton} w-full`}
        >
          {copied === "yes" ? <Check size={20} aria-hidden /> : <Copy size={20} aria-hidden />}
          {copied === "yes" ? "Copied" : "Copy comparison link"}
        </button>
        {copied === "no" && (
          <p role="alert" className="mt-2 select-all break-all text-[13px] text-warn">
            Couldn&apos;t copy here. Press and hold to copy: {link}
          </p>
        )}
      </div>
    </Panel>
  );
}
