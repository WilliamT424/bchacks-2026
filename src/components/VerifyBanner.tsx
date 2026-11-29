// One verdict per verify status (docs/api.md "Verify: the four states"), shown like an iOS verification sheet:
// a large seal, the verdict as a title, then what it means. Each state has its own icon and words, never colour alone.
import { BadgeAlert, BadgeCheck, BadgeHelp, BadgeX, Clock, TriangleAlert } from "lucide-react";
import { reportAge } from "@/lib/report/age";
import type { VerifyStatus } from "@/lib/report/status";

export type Verdict = { status: VerifyStatus; message: string; action: string | null };

export const VERDICT_LOOK = {
  verified: { Icon: BadgeCheck, tone: "ok", title: "Verified: unchanged since the scan" },
  modified: { Icon: BadgeX, tone: "bad", title: "Changed: this report was edited after signing" },
  not_found: { Icon: BadgeHelp, tone: "warn", title: "Report not found" },
  unable_to_verify: { Icon: BadgeAlert, tone: "warn", title: "Unable to verify" },
} as const;

export function VerifyBanner({ verdict, scannedAt }: { verdict: Verdict; scannedAt?: string }) {
  const { Icon, tone, title } = VERDICT_LOOK[verdict.status];
  const on =
    verdict.status === "verified" && scannedAt
      ? ` on ${new Date(scannedAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`
      : "";
  // Only a verified report's date is trustworthy enough to show.
  const age = verdict.status === "verified" && scannedAt ? reportAge(scannedAt) : null;
  return (
    <div role="status" className="overflow-hidden rounded-lg bg-surface">
      <div className="flex flex-col items-center px-6 pb-6 pt-8 text-center">
        {/* A filled seal with the mark cut out in the card colour, like SF Symbols' checkmark.seal.fill. */}
        <Icon size={76} strokeWidth={1.6} aria-hidden fill={`var(--${tone})`} className="shrink-0 text-surface" />
        <p className="mt-4 text-title2 text-display text-balance">
          {title}
          {on && <span className="mt-1 block text-[17px] font-normal leading-[22px] tracking-normal text-muted">{on}</span>}
        </p>
        <p className="mt-2 max-w-sm text-[15px] leading-5 text-muted">{verdict.message}</p>
        {verdict.action && <p className="mt-2 max-w-sm text-[15px] font-semibold leading-5">{verdict.action}</p>}
      </div>
      {age &&
        (age.stale ? (
          <p className="flex items-start gap-3 px-4 py-3.5 text-[15px] leading-5" style={{ background: "var(--warn-fill)" }}>
            <TriangleAlert size={20} aria-hidden className="shrink-0 text-warn" />
            {age.text}
          </p>
        ) : (
          <p className="relative flex items-start gap-3 px-4 py-3.5 text-[15px] leading-5 text-muted before:absolute before:inset-x-4 before:top-0 before:h-[0.5px] before:bg-separator">
            <Clock size={20} aria-hidden className="shrink-0" />
            {age.text}
          </p>
        ))}
    </div>
  );
}
