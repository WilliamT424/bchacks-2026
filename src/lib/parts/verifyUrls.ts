// URL verification, the anti-hallucination check (PLAN.md §14.6). Pure.
// An offer's URL counts as verified only if it appeared in the search results or citations.
import type { PartOffer } from "./types";

// Lowercase host, no fragment, no utm_* params, no trailing slash.
export function normalizeUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  for (const key of [...url.searchParams.keys()]) {
    if (key.toLowerCase().startsWith("utm_")) url.searchParams.delete(key);
  }
  const path = url.pathname.replace(/\/+$/, "");
  const search = url.searchParams.toString();
  return `${url.protocol}//${url.host.toLowerCase()}${path}${search ? `?${search}` : ""}`;
}

export function hostOf(raw: string): string | null {
  try {
    return new URL(raw.trim()).host.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

export type SeenUrls = { urls: Set<string>; hosts: Set<string> };

export function buildSeen(urls: Iterable<string>): SeenUrls {
  const seen: SeenUrls = { urls: new Set(), hosts: new Set() };
  for (const raw of urls) {
    const n = normalizeUrl(raw);
    const h = hostOf(raw);
    if (n) seen.urls.add(n);
    if (h) seen.hosts.add(h);
  }
  return seen;
}

export const LINK_NOT_VERIFIED = "link not verified";
export const UNVERIFIED_HINT = "unverified: no source link, so the price was removed";

// Exact (normalized) match → verified. Same host only → kept, unverified, fitment "check".
// Unknown host or no URL → URL and price dropped; the offer stays only as an unverified hint.
export function verifyOffer(offer: PartOffer, seen: SeenUrls): PartOffer {
  const normalized = offer.url ? normalizeUrl(offer.url) : null;
  if (normalized && seen.urls.has(normalized)) return { ...offer, verified: true };
  const host = offer.url ? hostOf(offer.url) : null;
  if (normalized && host && seen.hosts.has(host)) {
    return { ...offer, verified: false, fitment: "check", notes: [...(offer.notes ?? []), LINK_NOT_VERIFIED] };
  }
  const { url: _url, price: _price, ...rest } = offer;
  void _url;
  void _price;
  return { ...rest, verified: false, fitment: "check", notes: [...(offer.notes ?? []), UNVERIFIED_HINT] };
}

export function verifyOffers(offers: PartOffer[], seen: SeenUrls): PartOffer[] {
  return offers.map((o) => verifyOffer(o, seen));
}
