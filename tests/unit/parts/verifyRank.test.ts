// Protects anti-hallucination URL checks (PLAN.md §14.6) and merge/rank (§14.7).

import { describe, expect, it } from "vitest";
import { mergeOffers, normalizePartNumber, pickOffers, priceRangeFor, rankOffers } from "@/lib/parts/rank";
import type { PartOffer } from "@/lib/parts/types";
import { buildSeen, LINK_NOT_VERIFIED, normalizeUrl, verifyOffer } from "@/lib/parts/verifyUrls";

function offer(o: Partial<PartOffer>): PartOffer {
  return {
    title: "Part",
    kind: "aftermarket",
    supplier: "shop.example",
    retrievedAt: "2026-11-28T00:00:00Z",
    fitment: "likely",
    fitmentReason: "listed",
    source: "claude-web",
    verified: false,
    ...o,
  };
}

describe("URL verification", () => {
  const seen = buildSeen(["https://Parts.Example.com/cat/1418/", "https://dealer.example.org/oem?id=7&utm_source=x"]);

  it("normalizes host case, trailing slashes and utm params", () => {
    expect(normalizeUrl("https://Parts.Example.com/cat/1418/?utm_medium=a#top")).toBe("https://parts.example.com/cat/1418");
    expect(normalizeUrl("not a url")).toBeNull();
  });

  it("exact match → verified", () => {
    expect(verifyOffer(offer({ url: "https://parts.example.com/cat/1418", price: { amount: 520, currency: "USD" } }), seen)).toMatchObject({ verified: true, price: { amount: 520 } });
  });

  it("utm variant → verified", () => {
    expect(verifyOffer(offer({ url: "https://dealer.example.org/oem?id=7&utm_campaign=y" }), seen).verified).toBe(true);
  });

  it("host only → kept, unverified, fitment check, note", () => {
    const v = verifyOffer(offer({ url: "https://parts.example.com/cat/9999", fitment: "confirmed", price: { amount: 1, currency: "USD" } }), seen);
    expect(v).toMatchObject({ verified: false, fitment: "check", url: "https://parts.example.com/cat/9999", price: { amount: 1 } });
    expect(v.notes).toContain(LINK_NOT_VERIFIED);
  });

  it("invented host → URL and price dropped, kept only as a hint", () => {
    const v = verifyOffer(offer({ url: "https://made-up.example.net/p/1", price: { amount: 99, currency: "USD" }, partNumber: "AB-1" }), seen);
    expect(v.url).toBeUndefined();
    expect(v.price).toBeUndefined();
    expect(v).toMatchObject({ verified: false, fitment: "check", partNumber: "AB-1" });
  });
});

describe("merge and rank", () => {
  it("normalizes part numbers", () => {
    expect(normalizePartNumber("06k-131 701.ab")).toBe("06K131701AB");
  });

  it("dedupes by part number with dashes/spaces and confirms on 2 domains", () => {
    const merged = mergeOffers([
      offer({ partNumber: "06K-131-701", url: "https://a.example/x", fitment: "likely" }),
      offer({ partNumber: "06K 131701", url: "https://b.example/y", fitment: "check" }),
      offer({ url: "https://c.example/z" }),
      offer({ url: "https://c.example/z/" }),
    ]);
    expect(merged).toHaveLength(2);
    expect(merged[0]).toMatchObject({ fitment: "confirmed", partNumberNormalized: "06K131701" });
  });

  it("prefers confirmed + verified, OEM when preferred, cheaper aftermarket otherwise", () => {
    const oem = offer({ title: "OEM", kind: "oem", fitment: "confirmed", verified: true, partNumber: "O1", price: { amount: 95, currency: "USD" } });
    const am = offer({ title: "AM", kind: "aftermarket", fitment: "confirmed", verified: true, partNumber: "A1", price: { amount: 48, currency: "USD" } });
    expect(rankOffers([am, oem], true)[0].title).toBe("OEM");
    expect(rankOffers([oem, am], false)[0].title).toBe("AM");
    const unpriced = offer({ title: "NoPrice", fitment: "confirmed", verified: true, partNumber: "N1" });
    expect(rankOffers([unpriced, am], false).map((o) => o.title)).toEqual(["AM", "NoPrice"]);
  });

  it("picks 3 alternatives with at least one of a different kind", () => {
    const ams = [1, 2, 3, 4].map((n) => offer({ title: `AM${n}`, partNumber: `A${n}`, fitment: "confirmed", verified: true, price: { amount: 10 * n, currency: "USD" } }));
    const oem = offer({ title: "OEM", kind: "oem", partNumber: "O", fitment: "check", price: { amount: 200, currency: "USD" } });
    const { recommended, alternatives } = pickOffers(rankOffers([...ams, oem], false));
    expect(recommended?.title).toBe("AM1");
    expect(alternatives.map((a) => a.title)).toEqual(["AM2", "AM3", "OEM"]);
  });

  it("price range is min..max × qty", () => {
    const offers = [offer({ price: { amount: 32, currency: "USD" } }), offer({ price: { amount: 68.5, currency: "USD" } })];
    expect(priceRangeFor(offers, 8, "USD")).toEqual({ low: 256, high: 548, currency: "USD" });
    expect(priceRangeFor([offer({})], 1, "USD")).toBeNull();
  });
});
