// The small shared component set (PLAN.md §16.5, docs/design.md): Apple dark-mode inset grouped lists,
// capsule buttons, a glass navigation bar and a floating bottom toolbar.
import { ChevronRight, CircleCheck, Info, OctagonAlert, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import type { Severity } from "@/lib/rules/types";
import type { ApiFailure } from "./api";
import type { StepId } from "./appraisalSteps";
import { NavBar, PAGE_TITLE_ID } from "./NavBar";
import { StepBar } from "./StepBar";

const pressable = "transition-[background-color,border-color,color,opacity,transform] duration-150 ease-out active:scale-[0.97]";
const disabled = "disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100";
const capsule = "inline-flex min-h-[50px] items-center justify-center gap-2 rounded-full px-6 text-center text-[17px] font-semibold leading-[22px]";

/** The one main action on a screen: a filled blue capsule. */
export const primaryButton = `${capsule} bg-accent-fill text-on-accent hover:bg-[var(--accent-fill-hover)] ${pressable} ${disabled}`;

/** Other actions: a grey capsule with a white label. */
export const secondaryButton = `${capsule} bg-fill-strong text-fg hover:bg-surface-3 ${pressable} ${disabled}`;

/** A tinted capsule: blue label on a soft blue fill, for actions inside cards. */
export const tintedButton = `${capsule} bg-accent-soft text-accent hover:bg-[color-mix(in_srgb,var(--accent)_24%,transparent)] ${pressable} ${disabled}`;

/** A text-only button without a colour, for when the colour comes from the caller (e.g. `text-bad`). */
export const ghostBase = `inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-3 text-[17px] font-medium hover:bg-fill ${pressable} ${disabled}`;

export const ghostButton = `${ghostBase} text-accent`;

/** A glass capsule for the navigation bar's right-hand actions. */
export const navButton = `glass inline-flex h-11 shrink-0 items-center whitespace-nowrap justify-center gap-1.5 rounded-full px-4 text-[15px] font-semibold text-fg ${pressable} ${disabled}`;

/** A round glass icon button for the navigation bar. Give it an aria-label. */
export const navIconButton = `glass inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-fg ${pressable} ${disabled}`;

export const inputClass =
  "min-h-[50px] w-full rounded-[12px] border-0 bg-fill px-4 text-[17px] text-fg outline-none transition-shadow placeholder:text-faint focus:shadow-[0_0_0_2px_var(--accent)]";

export const labelClass = "mb-2 block px-1 text-[15px] font-semibold text-fg";

/** The app shell: a glass navigation bar, a large title, and an optional floating bottom toolbar. */
export function PageShell({
  title,
  subtitle,
  back,
  action,
  footer,
  steps,
  children,
}: {
  /** Older screens still pass an all-caps eyebrow; it is not shown. */
  eyebrow?: string;
  title: ReactNode;
  subtitle?: ReactNode;
  back?: { href: string; label: string };
  action?: ReactNode;
  footer?: ReactNode;
  /** No longer used: every screen is dark, and print is light (tokens.css). */
  light?: boolean;
  // Shows the appraisal step bar (issue #36) on appraisal screens.
  steps?: { appraisalId: string; current: StepId };
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-bg text-fg">
      {back || action ? (
        <NavBar back={back} action={action} title={typeof title === "string" ? title : undefined} />
      ) : (
        <div className="pt-[max(16px,env(safe-area-inset-top))] print:hidden" />
      )}
      <main id="main" className="mx-auto w-full max-w-[720px] flex-1 px-4 pb-16 pt-2 sm:px-5">
        {steps && <StepBar appraisalId={steps.appraisalId} current={steps.current} />}
        <h1 id={PAGE_TITLE_ID} className="text-large-title text-display">
          {title}
        </h1>
        {subtitle && <div className="mt-1.5 text-[15px] leading-5 text-muted">{subtitle}</div>}
        <div className="mt-7 space-y-9">{children}</div>
      </main>
      {footer && (
        <div className="scroll-edge-bottom sticky bottom-0 z-20 px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-2 print:hidden">
          <div className="mx-auto flex max-w-[720px] gap-3 [&>*]:flex-1 [&>*]:px-3">{footer}</div>
        </div>
      )}
    </div>
  );
}

/** A section header outside a card: bold title, optional count or action on the right. */
export function SectionHeader({ title, aside }: { title: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-2.5 flex items-baseline justify-between gap-3 px-1">
      <h2 className="text-title3">{title}</h2>
      {aside && <span className="tnum text-[15px] text-muted">{aside}</span>}
    </div>
  );
}

/** An inset grouped section: title outside the card, an optional count on the right and a footnote below.
 *  `id` makes the panel a link target. */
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
      {title && <SectionHeader title={title} aside={aside} />}
      <div className={`overflow-hidden rounded-lg bg-surface ${flush ? "" : "p-4"} ${className}`}>{children}</div>
      {note && <div className="mt-2 px-4 text-[13px] leading-[18px] text-muted">{note}</div>}
    </section>
  );
}

/** A list inside a flush Panel, with inset hairline separators between rows.
 *  Pass `icons` when the rows lead with an IconTile, so separators start at the text. */
export function Rows({ icons = false, children }: { icons?: boolean; children: ReactNode }) {
  return <ul className={`ios-rows ${icons ? "ios-rows-icons" : ""}`}>{children}</ul>;
}

/** Icon-tile colours: the iOS 26 dark system colours, used only behind white glyphs in IconTile. */
export const TILE = {
  blue: "#0071E3",
  green: "#30D158",
  orange: "#FF9230",
  red: "#FF4245",
  indigo: "#6D7CFF",
  gray: "#636366",
} as const;

/** A rounded-square icon like the ones in iOS Settings. */
export function IconTile({ color = TILE.blue, children }: { color?: string; children: ReactNode }) {
  return (
    <span aria-hidden className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[8px] text-white" style={{ background: color }}>
      {children}
    </span>
  );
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
        <span className="block text-[17px] leading-[22px]">{label}</span>
        {detail && <span className="mt-0.5 block text-[15px] leading-5 text-muted">{detail}</span>}
      </span>
      {value !== undefined && <span className="tnum shrink-0 text-right text-[17px] text-muted">{value}</span>}
      {href && <ChevronRight size={18} strokeWidth={2.5} aria-hidden className="-mr-1 shrink-0 text-faint opacity-70" />}
    </>
  );
  return (
    <li>
      {href ? (
        <Link href={href} className="flex min-h-[52px] items-center gap-3.5 px-4 py-3 transition-colors hover:bg-fill active:bg-surface-2">
          {body}
        </Link>
      ) : (
        <div className="flex min-h-[48px] items-center gap-3.5 px-4 py-3">{body}</div>
      )}
    </li>
  );
}

/** A label–value pair as a list row, like a Settings "About" row. Use inside `<dl className="ios-rows">` in a flush Panel. */
export function Field({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex min-h-[48px] items-baseline justify-between gap-4 px-4 py-3">
      <dt className="shrink-0 text-[17px]">{label}</dt>
      <dd className="tnum min-w-0 break-words text-right text-[17px] text-muted">{value}</dd>
    </div>
  );
}

/** A small label–value tile for grids (`<dl className="grid grid-cols-2 gap-3">`). */
export function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-md bg-surface-2 p-3.5">
      <dt className="text-[13px] text-muted">{label}</dt>
      <dd className="tnum mt-1 break-words text-[17px] font-semibold">{value}</dd>
    </div>
  );
}

/** A glanceable number: big rounded value, small label (Health-app style). */
export function StatTile({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="rounded-md bg-surface-2 p-3.5">
      <dt className="text-[13px] font-medium text-muted">{label}</dt>
      <dd className="font-rounded tnum mt-1 text-[26px] font-semibold leading-8 tracking-tight">
        {value}
        {unit && <span className="ml-1 text-[15px] font-medium text-muted">{unit}</span>}
      </dd>
    </div>
  );
}

export type Tone = "ok" | "warn" | "bad" | "info" | "neutral";

const toneStyle = (tone: Tone): CSSProperties =>
  tone === "neutral" ? { color: "var(--text-muted)", background: "var(--fill)" } : { color: `var(--${tone})`, background: `var(--${tone}-fill)` };

export function Pill({ tone = "neutral", icon, children }: { tone?: Tone; icon?: ReactNode; children: ReactNode }) {
  return (
    <span className="tnum inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-[3px] text-[13px] font-semibold" style={toneStyle(tone)}>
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
          <span key={n} className={`h-1.5 w-3.5 rounded-full ${n <= filled ? "bg-accent" : "bg-surface-3"}`} />
        ))}
      </span>
      {likelihood.charAt(0).toUpperCase() + likelihood.slice(1)} likelihood
    </span>
  );
}

export function CodeChip({ code }: { code: string }) {
  return (
    <span translate="no" className="inline-flex items-center rounded-[7px] bg-fill-strong px-2 py-0.5 font-mono-code text-[14px] font-semibold">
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
    <div role={role} className="flex gap-3 rounded-md px-4 py-3 text-[15px] leading-[21px]" style={{ background: `var(--${tone}-fill)` }}>
      <Icon size={20} aria-hidden className="mt-px shrink-0" style={{ color: `var(--${tone})` }} />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** The iOS activity indicator: eight spokes stepping around. */
export function Spinner({ size = 18, className = "" }: { size?: number; className?: string }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" className={`ios-spinner shrink-0 ${className}`}>
      {Array.from({ length: 8 }, (_, i) => (
        <rect key={i} x="10.75" y="1.5" width="2.5" height="6.5" rx="1.25" fill="currentColor" opacity={0.2 + (i * 0.8) / 7} transform={`rotate(${i * 45} 12 12)`} />
      ))}
    </svg>
  );
}

export function Loading({ label }: { label: string }) {
  return (
    <p role="status" className="appear-delayed flex items-center gap-3 py-8 text-[15px] text-muted">
      <Spinner size={20} />
      {label}
    </p>
  );
}

export function ErrorState({ error, onRetry, children }: { error: ApiFailure; onRetry?: () => void; children?: ReactNode }) {
  return (
    <div role="alert" className="rounded-lg bg-surface p-4">
      <p className="flex items-start gap-2.5 text-[17px] font-semibold">
        <OctagonAlert size={22} aria-hidden className="mt-px shrink-0 text-bad" />
        {error.message}
      </p>
      {error.action && !error.message.includes(error.action) && <p className="mt-1 pl-8 text-[15px] text-muted">{error.action}</p>}
      <div className="mt-4 flex flex-wrap gap-3 pl-8">
        {error.code === "pin_required" ? (
          <Link href="/" className={primaryButton}>
            Enter PIN
          </Link>
        ) : error.code === "not_found" ? (
          // Trying again can't bring it back.
          <Link href="/" className={primaryButton}>
            Go home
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
