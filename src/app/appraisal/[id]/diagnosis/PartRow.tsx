// One part a cause needs: the recommended price, with every offer behind a disclosure.
import { formatPrice } from "@/components/format";
import type { PartOffer, PartsResult } from "@/lib/parts/types";

const FITMENT = { confirmed: "Fitment confirmed", likely: "Likely fits", check: "Check fitment" } as const;
const KIND = { oem: "OEM", aftermarket: "Aftermarket", remanufactured: "Remanufactured", used: "Used", unknown: "Type unknown" } as const;

function Offer({ offer }: { offer: PartOffer }) {
  return (
    <li className="border-t border-[var(--border)] pt-3 text-sm">
      <div className="flex justify-between gap-3">
        <span>{offer.title}</span>
        <span className="whitespace-nowrap font-mono-code">
          {offer.price ? formatPrice(offer.price.amount, offer.price.currency) : "No price"}
        </span>
      </div>
      <p className="mt-1 break-words text-xs text-[var(--text-muted)]">
        {[KIND[offer.kind], offer.brand, offer.partNumber && `Part # ${offer.partNumber}`, offer.supplier].filter(Boolean).join(" · ")}
      </p>
      <p className="mt-1 text-xs text-[var(--text-muted)]">
        {FITMENT[offer.fitment]}: {offer.fitmentReason}
      </p>
      {offer.source === "mock" && <p className="mt-1 font-mono-code text-xs font-bold text-[var(--warn)]">DEMO DATA</p>}
      {offer.notes?.map((note) => (
        <p key={note} className="mt-1 text-xs text-[var(--text-muted)]">
          {note}
        </p>
      ))}
      {/* Demo offers only carry placeholder addresses, so there is nothing to link to. */}
      {offer.url && offer.source !== "mock" && (
        <a className="inline-flex min-h-11 items-center underline" href={offer.url} target="_blank" rel="noreferrer">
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
      <span>{label}</span>
      <span className="text-right font-mono-code">
        {result ? (price ?? "No verified listing") : status}
        {best?.source === "mock" && <span className="ml-2 text-xs font-bold text-[var(--warn)]">DEMO</span>}
      </span>
    </>
  );
  const row = "flex min-h-11 items-center justify-between gap-3 py-2 text-sm";

  if (!result) return <li className={`${row} border-t border-[var(--border)]`}>{summary}</li>;

  return (
    <li className="border-t border-[var(--border)]">
      <details>
        <summary className={`${row} cursor-pointer`}>{summary}</summary>
        <ul className="space-y-3 pb-3">
          {[best, ...result.alternatives].map((offer, i) => offer && <Offer key={`${offer.title}-${i}`} offer={offer} />)}
        </ul>
        {result.searchLinks.length > 0 && (
          <p className="pb-3 text-sm">
            Search yourself (not verified listings):{" "}
            {result.searchLinks.map((link) => (
              <a key={link.url} className="mr-3 inline-flex min-h-11 items-center underline" href={link.url} target="_blank" rel="noreferrer">
                {link.label}
              </a>
            ))}
          </p>
        )}
      </details>
    </li>
  );
}
