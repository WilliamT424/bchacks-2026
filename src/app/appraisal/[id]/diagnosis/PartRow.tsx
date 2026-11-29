// One part a cause needs: the recommended price, with every offer behind a disclosure.
// Rows sit in a `bg-surface-2` well, so secondary text is `text-muted` (text-faint fails AA there).
import { ChevronRight, ExternalLink } from "lucide-react";
import { formatPrice } from "@/components/format";
import { Pill, type Tone } from "@/components/ui";
import { brandText } from "../order/orderView";
import type { PartOffer, PartsResult } from "@/lib/parts/types";

const FITMENT: Record<PartOffer["fitment"], { label: string; tone: Tone }> = {
  confirmed: { label: "Fitment confirmed", tone: "ok" },
  likely: { label: "Likely fits", tone: "info" },
  check: { label: "Check fitment", tone: "warn" },
};
const KIND = { oem: "OEM", aftermarket: "Aftermarket", remanufactured: "Remanufactured", used: "Used", unknown: "Type unknown" } as const;

// An inset hairline above a block, like the separators between iOS list rows.
const hairline = "relative before:absolute before:left-4 before:right-0 before:top-0 before:h-[0.5px] before:bg-separator";

function Offer({ offer, recommended }: { offer: PartOffer; recommended: boolean }) {
  const fitment = FITMENT[offer.fitment];
  return (
    <li className="px-4 py-3 text-[15px] leading-5">
      {recommended && <span className="mb-0.5 block text-[13px] font-semibold text-accent">Recommended</span>}
      <div className="flex justify-between gap-3">
        <span className="min-w-0">{offer.title}</span>
        <span className="tnum whitespace-nowrap font-semibold">
          {offer.price ? formatPrice(offer.price.amount, offer.price.currency) : "No price"}
        </span>
      </div>
      <p className="mt-1 break-words text-[13px] leading-[18px] text-muted">
        {[KIND[offer.kind], brandText(offer.brand, offer.kind), offer.supplier].filter(Boolean).join(" · ")}
        {offer.partNumber && (
          <>
            {" · "}Part #{" "}
            <span translate="no" className="font-mono-code">
              {offer.partNumber}
            </span>
          </>
        )}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <Pill tone={fitment.tone}>{fitment.label}</Pill>
        {offer.source === "mock" && <Pill tone="warn">Demo data</Pill>}
      </div>
      <p className="mt-1.5 text-[13px] leading-[18px] text-muted">{offer.fitmentReason}</p>
      {offer.notes?.map((note) => (
        <p key={note} className="mt-1 text-[13px] leading-[18px] text-muted">
          {note}
        </p>
      ))}
      {/* Demo offers only carry placeholder addresses, so there is nothing to link to. */}
      {offer.url && offer.source !== "mock" && (
        <a className="-mb-2 inline-flex min-h-11 items-center gap-1.5 font-semibold text-accent" href={offer.url} target="_blank" rel="noreferrer">
          <ExternalLink size={16} aria-hidden />
          View listing
        </a>
      )}
    </li>
  );
}

export function PartRow({
  label,
  detail,
  status,
  result,
}: {
  label: string;
  // Position and quantity, shown small under the part name.
  detail?: string;
  // Shown instead of a price when there is no lookup result.
  status: string;
  result: PartsResult | undefined;
}) {
  const best = result?.recommended;
  const price = best?.price ? formatPrice(best.price.amount, best.price.currency) : null;
  const demo = best?.source === "mock";
  const summary = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] leading-[21px]">{label}</span>
        {(detail || demo) && (
          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] leading-[18px] text-muted">
            {detail}
            {demo && <Pill tone="warn">Demo</Pill>}
          </span>
        )}
      </span>
      <span className={`tnum shrink-0 text-right text-[16px] ${price ? "font-semibold" : "text-muted"}`}>
        {result ? (price ?? "No verified listing") : status}
      </span>
    </>
  );
  const row = "flex min-h-[52px] items-center gap-3 px-4 py-2.5";

  if (!result) return <li className={row}>{summary}</li>;

  const offers = [best, ...result.alternatives].filter((o): o is PartOffer => Boolean(o));
  return (
    <li>
      <details className="group">
        <summary className={`${row} cursor-pointer transition-colors active:bg-surface-3`}>
          {summary}
          <ChevronRight size={18} strokeWidth={2.5} aria-hidden className="-mr-1 shrink-0 text-muted transition-transform duration-150 group-open:rotate-90" />
        </summary>
        <ul className={`ios-rows ${hairline}`}>
          {offers.map((offer, i) => (
            <Offer key={`${offer.title}-${i}`} offer={offer} recommended={offer === best} />
          ))}
        </ul>
        {result.searchLinks.length > 0 && (
          <p className={`${hairline} px-4 py-2 text-[13px] leading-[18px] text-muted`}>
            Search yourself (not verified listings):{" "}
            {result.searchLinks.map((link) => (
              <a
                key={link.url}
                className="mr-3 inline-flex min-h-11 items-center font-semibold text-accent"
                href={link.url}
                target="_blank"
                rel="noreferrer"
              >
                {link.label}
              </a>
            ))}
          </p>
        )}
      </details>
    </li>
  );
}
