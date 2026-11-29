// One part a cause needs: the recommended price, with every offer behind a disclosure.
import { ChevronRight, ExternalLink } from "lucide-react";
import { formatPrice } from "@/components/format";
import { Pill, type Tone } from "@/components/ui";
import type { PartOffer, PartsResult } from "@/lib/parts/types";

const FITMENT: Record<PartOffer["fitment"], { label: string; tone: Tone }> = {
  confirmed: { label: "Fitment confirmed", tone: "ok" },
  likely: { label: "Likely fits", tone: "info" },
  check: { label: "Check fitment", tone: "warn" },
};
const KIND = { oem: "OEM", aftermarket: "Aftermarket", remanufactured: "Remanufactured", used: "Used", unknown: "Type unknown" } as const;

function Offer({ offer, recommended }: { offer: PartOffer; recommended: boolean }) {
  const fitment = FITMENT[offer.fitment];
  return (
    <li className="px-3 py-3 text-[15px]">
      <div className="flex justify-between gap-3">
        <span className="min-w-0">
          {recommended && <span className="mb-0.5 block text-[13px] font-semibold text-peach">Recommended</span>}
          {offer.title}
        </span>
        <span className="tnum whitespace-nowrap font-semibold">
          {offer.price ? formatPrice(offer.price.amount, offer.price.currency) : "No price"}
        </span>
      </div>
      <p className="mt-1 break-words text-[13px] text-muted">
        {[KIND[offer.kind], offer.brand, offer.supplier].filter(Boolean).join(" · ")}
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
      <p className="mt-1.5 text-[13px] leading-5 text-muted">{offer.fitmentReason}</p>
      {offer.notes?.map((note) => (
        <p key={note} className="mt-1 text-[13px] leading-5 text-muted">
          {note}
        </p>
      ))}
      {/* Demo offers only carry placeholder addresses, so there is nothing to link to. */}
      {offer.url && offer.source !== "mock" && (
        <a className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-peach" href={offer.url} target="_blank" rel="noreferrer">
          <ExternalLink size={14} aria-hidden />
          View listing
        </a>
      )}
    </li>
  );
}

export function PartRow({
  label,
  status,
  result,
}: {
  label: string;
  // Shown instead of a price when there is no lookup result.
  status: string;
  result: PartsResult | undefined;
}) {
  const best = result?.recommended;
  const price = best?.price ? formatPrice(best.price.amount, best.price.currency) : null;
  const summary = (
    <>
      <span className="min-w-0 flex-1">
        {label}
        {best?.source === "mock" && (
          <span className="mt-1 block">
            <Pill tone="warn">Demo</Pill>
          </span>
        )}
      </span>
      <span className={`tnum text-right ${price ? "font-semibold" : "text-muted"}`}>{result ? (price ?? "No verified listing") : status}</span>
    </>
  );
  const row = "flex min-h-12 items-center gap-3 px-3 py-2 text-[15px]";

  if (!result) return <li className={row}>{summary}</li>;

  const offers = [best, ...result.alternatives].filter((o): o is PartOffer => Boolean(o));
  return (
    <li>
      <details className="group">
        <summary className={`${row} cursor-pointer transition-colors hover:bg-surface-2`}>
          {summary}
          <ChevronRight size={18} aria-hidden className="shrink-0 text-faint transition-transform duration-150 group-open:rotate-90" />
        </summary>
        <ul className="divide-y divide-separator border-t border-separator">
          {offers.map((offer, i) => (
            <Offer key={`${offer.title}-${i}`} offer={offer} recommended={offer === best} />
          ))}
        </ul>
        {result.searchLinks.length > 0 && (
          <p className="border-t border-separator px-3 py-2 text-[13px] text-muted">
            Search yourself (not verified listings):{" "}
            {result.searchLinks.map((link) => (
              <a
                key={link.url}
                className="mr-3 inline-flex min-h-11 items-center font-semibold text-peach"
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
