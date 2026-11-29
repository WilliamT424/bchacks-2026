// One banner per verify status (docs/api.md "Verify: the four states").
import { CircleCheck, CircleHelp, Clock, OctagonAlert, SearchX, TriangleAlert } from "lucide-react";
import { reportAge } from "@/lib/report/age";
import type { VerifyStatus } from "@/lib/report/status";

export type Verdict = { status: VerifyStatus; message: string; action: string | null };

const LOOK = {
  verified: { Icon: CircleCheck, tone: "ok", title: "Verified: unchanged since the scan" },
  modified: { Icon: OctagonAlert, tone: "bad", title: "Changed: this report was edited after signing" },
  not_found: { Icon: SearchX, tone: "warn", title: "Report not found" },
  unable_to_verify: { Icon: CircleHelp, tone: "warn", title: "Unable to verify" },
} as const;

export function VerifyBanner({ verdict, scannedAt }: { verdict: Verdict; scannedAt?: string }) {
  const { Icon, tone, title } = LOOK[verdict.status];
  const on =
    verdict.status === "verified" && scannedAt
      ? ` on ${new Date(scannedAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`
      : "";
  // Only a verified report's date is trustworthy enough to show.
  const age = verdict.status === "verified" && scannedAt ? reportAge(scannedAt) : null;
  return (
    <div role="status" className="flex gap-4 rounded-md border-2 p-5" style={{ borderColor: `var(--${tone})`, background: `var(--${tone}-fill)` }}>
      <Icon size={36} aria-hidden className="shrink-0" style={{ color: `var(--${tone})` }} />
      <div className="min-w-0">
        <p className="text-[22px] font-bold leading-tight tracking-tight">
          {title}
          {on}
        </p>
        <p className="mt-2 text-[15px] leading-6 text-muted">{verdict.message}</p>
        {verdict.action && <p className="mt-1 text-[15px] leading-6 text-muted">{verdict.action}</p>}
        {age &&
          (age.stale ? (
            <p className="mt-3 flex items-start gap-2 rounded-sm p-2 text-[15px] font-semibold" style={{ background: "var(--warn-fill)" }}>
              <TriangleAlert size={18} aria-hidden className="mt-0.5 shrink-0" style={{ color: "var(--warn)" }} />
              {age.text}
            </p>
          ) : (
            <p className="mt-3 flex items-start gap-2 text-[15px] text-muted">
              <Clock size={18} aria-hidden className="mt-0.5 shrink-0" />
              {age.text}
            </p>
          ))}
      </div>
    </div>
  );
}
