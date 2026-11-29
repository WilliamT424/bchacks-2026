// One banner per verify status (docs/api.md "Verify: the four states").
import { CircleCheck, CircleHelp, Clock, OctagonAlert, SearchX, TriangleAlert } from "lucide-react";
import { reportAge } from "@/lib/report/age";
import type { VerifyStatus } from "@/lib/report/status";

export type Verdict = { status: VerifyStatus; message: string; action: string | null };

const LOOK = {
  verified: { Icon: CircleCheck, color: "var(--ok)", title: "Verified: unchanged since the scan" },
  modified: { Icon: OctagonAlert, color: "var(--bad)", title: "Changed: this report was edited after signing" },
  not_found: { Icon: SearchX, color: "var(--warn)", title: "Report not found" },
  unable_to_verify: { Icon: CircleHelp, color: "var(--warn)", title: "Unable to verify" },
} as const;

export function VerifyBanner({ verdict, scannedAt }: { verdict: Verdict; scannedAt?: string }) {
  const { Icon, color, title } = LOOK[verdict.status];
  const on =
    verdict.status === "verified" && scannedAt
      ? ` on ${new Date(scannedAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`
      : "";
  // Only a verified report's date is trustworthy enough to show.
  const age = verdict.status === "verified" && scannedAt ? reportAge(scannedAt) : null;
  return (
    <div role="status" className="border-4 bg-[var(--surface)] p-5" style={{ borderColor: color }}>
      <Icon size={40} aria-hidden style={{ color }} />
      <p className="font-display mt-3 text-2xl font-bold">
        {title}
        {on}
      </p>
      <p className="mt-2 text-sm text-[var(--text-muted)]">{verdict.message}</p>
      {verdict.action && <p className="mt-1 text-sm text-[var(--text-muted)]">{verdict.action}</p>}
      {age &&
        (age.stale ? (
          <p className="mt-3 flex items-start gap-2 border-2 p-2 text-sm font-semibold" style={{ borderColor: "var(--warn)" }}>
            <TriangleAlert size={18} aria-hidden className="shrink-0" style={{ color: "var(--warn)" }} />
            {age.text}
          </p>
        ) : (
          <p className="mt-3 flex items-start gap-2 text-sm text-[var(--text-muted)]">
            <Clock size={18} aria-hidden className="shrink-0" />
            {age.text}
          </p>
        ))}
    </div>
  );
}
