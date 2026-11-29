// The small shared component set (PLAN.md §16.5), in the style of the home and connect screens.
import { Info, OctagonAlert, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Severity } from "@/lib/rules/types";
import type { ApiFailure } from "./api";
import type { StepId } from "./appraisalSteps";
import { StepBar } from "./StepBar";

export const primaryButton =
  "inline-flex min-h-12 items-center justify-center bg-[var(--peach)] px-5 font-mono-code text-xs font-bold tracking-wider text-[#12143A] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";

export const secondaryButton =
  "inline-flex min-h-12 items-center justify-center border border-[var(--border)] px-5 font-mono-code text-xs tracking-wider text-[var(--text)] transition-colors hover:bg-[var(--surface-2)] disabled:cursor-not-allowed disabled:opacity-50";

export function PageShell({
  eyebrow,
  title,
  back,
  light = false,
  steps,
  children,
}: {
  eyebrow: string;
  title: string;
  back?: { href: string; label: string };
  light?: boolean;
  // Shows the appraisal step bar (issue #36) on appraisal screens.
  steps?: { appraisalId: string; current: StepId };
  children: ReactNode;
}) {
  return (
    <main className={`min-h-screen px-4 py-8 sm:px-8 ${light ? "report-light bg-[var(--bg)] text-[var(--text)]" : "app-background"}`}>
      <div className="mx-auto max-w-[720px]">
        {steps && <StepBar appraisalId={steps.appraisalId} current={steps.current} />}
        {back && (
          <Link href={back.href} className="mb-4 inline-flex min-h-11 items-center font-mono-code text-sm text-[var(--text-muted)] hover:underline">
            ← {back.label}
          </Link>
        )}
        <p className="font-mono-code text-xs tracking-[0.2em] text-[var(--text-muted)]">{eyebrow}</p>
        <h1 className="font-display mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
        <div className="mt-6 space-y-6">{children}</div>
      </div>
    </main>
  );
}

// `id` makes the panel a link target, e.g. #share for the step bar (issue #36).
export function Panel({ title, children, className = "", id }: { title?: string; children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={`scroll-mt-4 border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-6 ${className}`}>
      {title && <h2 className="font-display mb-4 text-xl font-bold">{title}</h2>}
      {children}
    </section>
  );
}

// Severity is always icon, label and colour together, never colour alone.
const SEVERITY = {
  high: { label: "HIGH", Icon: OctagonAlert, color: "var(--bad)" },
  medium: { label: "MEDIUM", Icon: TriangleAlert, color: "var(--warn)" },
  info: { label: "INFO", Icon: Info, color: "var(--info)" },
} as const;

export const severityColor = (severity: Severity) => SEVERITY[severity].color;

export function SeverityBadge({ severity }: { severity: Severity }) {
  const { label, Icon, color } = SEVERITY[severity];
  return (
    <span className="inline-flex items-center gap-1.5 font-mono-code text-xs font-bold" style={{ color }}>
      <Icon size={16} aria-hidden />
      {label}
    </span>
  );
}

export function CodeChip({ code }: { code: string }) {
  return <span className="border border-[var(--border)] bg-[var(--surface-2)] px-2 py-1 font-mono-code text-sm font-bold">{code}</span>;
}

export function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-[var(--border)] bg-[var(--surface-2)] p-3">
      <dt className="font-mono-code text-[11px] tracking-wider text-[var(--text-muted)]">{label}</dt>
      <dd className="mt-1 break-words font-mono-code text-sm">{value}</dd>
    </div>
  );
}

export function Loading({ label }: { label: string }) {
  return (
    <p role="status" className="py-8 font-mono-code text-xs tracking-wider text-[var(--text-muted)]">
      {label}
    </p>
  );
}

export function ErrorState({ error, onRetry, children }: { error: ApiFailure; onRetry?: () => void; children?: ReactNode }) {
  return (
    <div role="alert" className="border border-[var(--bad)] p-4">
      <p className="flex items-center gap-2 font-semibold">
        <OctagonAlert size={18} aria-hidden className="shrink-0 text-[var(--bad)]" />
        {error.message}
      </p>
      {error.action && !error.message.includes(error.action) && <p className="mt-2 text-sm text-[var(--text-muted)]">{error.action}</p>}
      <div className="mt-4 flex flex-wrap gap-3">
        {error.code === "pin_required" ? (
          <Link href="/" className={primaryButton}>
            ENTER PIN
          </Link>
        ) : (
          onRetry && (
            <button type="button" onClick={onRetry} className={primaryButton}>
              TRY AGAIN
            </button>
          )
        )}
        {children}
      </div>
    </div>
  );
}
