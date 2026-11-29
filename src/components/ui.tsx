// The small shared component set (PLAN.md §16.5): grouped cards, list rows and an app shell.
import { ChevronLeft, ChevronRight, CircleCheck, Info, LoaderCircle, OctagonAlert, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Severity } from "@/lib/rules/types";
import type { ApiFailure } from "./api";
import type { StepId } from "./appraisalSteps";
import { StepBar } from "./StepBar";

const pressable = "transition-[background-color,border-color,color,opacity,transform] duration-150 ease-out active:scale-[0.98]";
const disabled = "disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100";

export const primaryButton = `inline-flex min-h-12 items-center justify-center gap-2 rounded-[12px] bg-peach px-5 text-base font-semibold text-on-peach hover:bg-[#FBE0AE] ${pressable} ${disabled}`;

export const secondaryButton = `inline-flex min-h-12 items-center justify-center gap-2 rounded-[12px] border border-separator bg-surface-2 px-5 text-base font-semibold text-fg hover:border-line hover:bg-line ${pressable} ${disabled}`;

/** A text-only button without a colour, for when the colour comes from the caller (e.g. `text-bad`). */
export const ghostBase = `inline-flex min-h-11 items-center justify-center gap-1.5 rounded-sm px-2 text-[15px] font-semibold hover:bg-surface-2 ${pressable} ${disabled}`;

export const ghostButton = `${ghostBase} text-peach`;

export const inputClass =
  "min-h-12 w-full rounded-sm border border-line bg-bg px-4 text-[17px] text-fg transition-colors placeholder:text-faint hover:border-faint focus:border-peach";

export const labelClass = "mb-2 block text-[15px] font-semibold";

/** The app shell: a translucent top bar, a large title, and an optional sticky bottom action bar. */
export function PageShell({
  title,
  subtitle,
  back,
  action,
  footer,
  light = false,
  steps,
  children,
}: {
  /** Older screens still pass an all-caps eyebrow; it is no longer shown. */
  eyebrow?: string;
  title: ReactNode;
  subtitle?: ReactNode;
  back?: { href: string; label: string };
  action?: ReactNode;
  footer?: ReactNode;
  light?: boolean;
  // Shows the appraisal step bar (issue #36) on appraisal screens.
  steps?: { appraisalId: string; current: StepId };
  children: ReactNode;
}) {
  return (
    <div className={`flex min-h-screen flex-col ${light ? "report-light bg-bg text-fg" : "app-background"}`}>
      {(back || action) && (
        <header className="glass sticky top-0 z-20 border-b border-separator pt-[env(safe-area-inset-top)]">
          <div className="mx-auto flex min-h-14 max-w-[720px] items-center justify-between gap-2 px-2 sm:px-4">
            {back ? (
              <Link href={back.href} className={`${light ? `${ghostBase} text-info` : ghostButton} -ml-1 pl-1`}>
                <ChevronLeft size={22} aria-hidden className="-mr-1" />
                {back.label}
              </Link>
            ) : (
              <span />
            )}
            {action}
          </div>
        </header>
      )}
      <main id="main" className="mx-auto w-full max-w-[720px] flex-1 px-4 pb-12 pt-6 sm:px-6">
        {steps && <StepBar appraisalId={steps.appraisalId} current={steps.current} />}
        <h1 className="text-[32px] font-bold leading-tight tracking-tight sm:text-[34px]">{title}</h1>
        {subtitle && <div className="mt-1 text-[15px] text-muted">{subtitle}</div>}
        <div className="mt-6 space-y-8">{children}</div>
      </main>
      {footer && (
        <div className="glass sticky bottom-0 z-20 border-t border-separator px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3">
          <div className="mx-auto flex max-w-[720px] gap-3 [&>*]:flex-1">{footer}</div>
        </div>
      )}
    </div>
  );
}

/** A grouped section: title outside the card, an optional count on the right and a footnote below.
 *  `id` makes the panel a link target, e.g. #share for the step bar (issue #36). */
export function Panel({
  title,
  aside,
  note,
  flush = false,
  className = "",
  id,
  children,
}: {
  title?: ReactNode;
  aside?: ReactNode;
  note?: ReactNode;
  flush?: boolean;
  className?: string;
  id?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-20">
      {title && (
        <div className="mb-2 flex items-baseline justify-between gap-3 px-1">
          <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
          {aside && <span className="tnum text-[15px] text-muted">{aside}</span>}
        </div>
      )}
      <div className={`overflow-hidden rounded-md border border-separator bg-surface shadow-card ${flush ? "" : "p-4"} ${className}`}>
        {children}
      </div>
      {note && <div className="mt-2 px-1 text-[13px] leading-5 text-muted">{note}</div>}
    </section>
  );
}

/** A list inside a flush Panel, with separators between rows. */
export function Rows({ children }: { children: ReactNode }) {
  return <ul className="divide-y divide-separator">{children}</ul>;
}

/** One list row: optional leading icon, a label with an optional detail line, and a value on the right. */
export function Row({
  label,
  detail,
  value,
  icon,
  href,
}: {
  label: ReactNode;
  detail?: ReactNode;
  value?: ReactNode;
  icon?: ReactNode;
  href?: string;
}) {
  const body = (
    <>
      {icon && <span className="flex shrink-0 items-center">{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] leading-snug">{label}</span>
        {detail && <span className="mt-0.5 block text-[13px] leading-5 text-muted">{detail}</span>}
      </span>
      {value !== undefined && <span className="tnum shrink-0 text-right text-[15px] text-muted">{value}</span>}
      {href && <ChevronRight size={18} aria-hidden className="shrink-0 text-faint" />}
    </>
  );
  return (
    <li>
      {href ? (
        <Link href={href} className="flex min-h-14 items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-2 active:bg-surface-2">
          {body}
        </Link>
      ) : (
        <div className="flex min-h-12 items-center gap-3 px-4 py-3">{body}</div>
      )}
    </li>
  );
}

/** A label–value pair as a list row. Use inside `<dl className="divide-y divide-separator">` in a flush Panel. */
export function Field({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 px-4 py-3">
      <dt className="text-[15px] text-muted">{label}</dt>
      <dd className="tnum min-w-0 break-words text-right text-[15px] font-medium">{value}</dd>
    </div>
  );
}

/** A small label–value tile for grids (`<dl className="grid grid-cols-2 gap-3">`). */
export function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-sm bg-surface-2 p-3">
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className="tnum mt-1 break-words text-[16px] font-semibold">{value}</dd>
    </div>
  );
}

/** A glanceable number: big value, small label. */
export function StatTile({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="rounded-sm bg-surface-2 p-3">
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className="tnum mt-1 text-2xl font-semibold tracking-tight">
        {value}
        {unit && <span className="ml-1 text-[15px] font-medium text-muted">{unit}</span>}
      </dd>
    </div>
  );
}

export type Tone = "ok" | "warn" | "bad" | "info" | "neutral";

const toneStyle = (tone: Tone) =>
  tone === "neutral" ? { color: "var(--text-muted)", background: "var(--surface-2)" } : { color: `var(--${tone})`, background: `var(--${tone}-fill)` };

export function Pill({ tone = "neutral", icon, children }: { tone?: Tone; icon?: ReactNode; children: ReactNode }) {
  return (
    <span className="tnum inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[13px] font-semibold" style={toneStyle(tone)}>
      {icon}
      {children}
    </span>
  );
}

// Severity is always icon, label and colour together, never colour alone.
const SEVERITY = {
  high: { label: "High", Icon: OctagonAlert, tone: "bad" },
  medium: { label: "Medium", Icon: TriangleAlert, tone: "warn" },
  info: { label: "Info", Icon: Info, tone: "info" },
} as const;

export const severityColor = (severity: Severity) => `var(--${SEVERITY[severity].tone})`;

// `label` replaces the English word, e.g. on the French customer report (issue #53).
export function SeverityBadge({ severity, label }: { severity: Severity; label?: string }) {
  const { label: english, Icon, tone } = SEVERITY[severity];
  return (
    <Pill tone={tone} icon={<Icon size={14} aria-hidden />}>
      {label ?? english}
    </Pill>
  );
}

const LIKELIHOOD = { low: 1, medium: 2, high: 3 } as const;

/** Three segments plus a label, so likelihood never relies on colour alone. */
export function LikelihoodMeter({ likelihood }: { likelihood: keyof typeof LIKELIHOOD }) {
  const filled = LIKELIHOOD[likelihood];
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap text-[13px] font-medium text-muted">
      <span aria-hidden className="flex gap-0.5">
        {[1, 2, 3].map((n) => (
          <span key={n} className={`h-2 w-3 rounded-[2px] ${n <= filled ? "bg-peach" : "bg-line"}`} />
        ))}
      </span>
      {likelihood.charAt(0).toUpperCase() + likelihood.slice(1)} likelihood
    </span>
  );
}

export function CodeChip({ code }: { code: string }) {
  return (
    <span translate="no" className="inline-flex items-center rounded-[6px] bg-surface-2 px-2 py-0.5 font-mono-code text-sm font-bold">
      {code}
    </span>
  );
}

/** A VIN in mono, grouped 3-6-8 so it can be read aloud. */
export function VinDisplay({ vin }: { vin: string }) {
  const grouped = vin.length === 17 ? `${vin.slice(0, 3)} ${vin.slice(3, 9)} ${vin.slice(9)}` : vin;
  return (
    <span translate="no" className="font-mono-code tracking-wide">
      {grouped}
    </span>
  );
}

const NOTICE = { warn: TriangleAlert, info: Info, bad: OctagonAlert, ok: CircleCheck } as const;

/** An inline banner: demo data, partial scan, warnings. */
export function Notice({ tone = "info", role, children }: { tone?: keyof typeof NOTICE; role?: "alert" | "status"; children: ReactNode }) {
  const Icon = NOTICE[tone];
  return (
    <div role={role} className="flex gap-3 rounded-sm p-3 text-[15px] leading-6" style={{ background: `var(--${tone}-fill)` }}>
      <Icon size={20} aria-hidden className="mt-0.5 shrink-0" style={{ color: `var(--${tone})` }} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function Spinner({ size = 18, className = "" }: { size?: number; className?: string }) {
  return <LoaderCircle size={size} aria-hidden className={`animate-spin ${className}`} />;
}

export function Loading({ label }: { label: string }) {
  return (
    <p role="status" className="appear-delayed flex items-center gap-3 py-8 text-[15px] text-muted">
      <Spinner />
      {label}
    </p>
  );
}

export function ErrorState({ error, onRetry, children }: { error: ApiFailure; onRetry?: () => void; children?: ReactNode }) {
  return (
    <div role="alert" className="rounded-md p-4" style={{ background: "var(--bad-fill)" }}>
      <p className="flex items-start gap-2 font-semibold">
        <OctagonAlert size={20} aria-hidden className="mt-0.5 shrink-0 text-bad" />
        {error.message}
      </p>
      {error.action && !error.message.includes(error.action) && <p className="mt-1 pl-7 text-[15px] text-muted">{error.action}</p>}
      <div className="mt-4 flex flex-wrap gap-3 pl-7">
        {error.code === "pin_required" ? (
          <Link href="/" className={primaryButton}>
            Enter PIN
          </Link>
        ) : (
          onRetry && (
            <button type="button" onClick={onRetry} className={primaryButton}>
              Try again
            </button>
          )
        )}
        {children}
      </div>
    </div>
  );
}
