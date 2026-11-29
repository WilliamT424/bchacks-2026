// The words on the link preview card for a verify link (issue #114). Chat apps show it before anyone opens the
// page, so it states nothing about the car unless the signature checks out, and never names a person.
import { APP_NAME } from "../brand";
import { flaggedCodesUnread } from "../rules/unread";
import { SignedReportPayloadSchema } from "./payload";
import type { VerifyStatus } from "./status";

export type LinkCard = {
  badge: "Signed scan" | null;
  title: string;
  facts: string[];
  demo: boolean;
  // One line for og:title and the image's alt text.
  summary: string;
};

const GENERIC: LinkCard = {
  badge: null,
  title: "Vehicle scan report",
  facts: ["Open the link to check it."],
  demo: false,
  summary: `${APP_NAME} vehicle scan report`,
};

/** `report` is the stored report with the server's signature check, or null when there is no such report. */
export function linkCard(report: { status: VerifyStatus; payload: unknown } | null): LinkCard {
  if (report?.status !== "verified") return GENERIC;
  const parsed = SignedReportPayloadSchema.safeParse(report.payload);
  if (!parsed.success) return GENERIC;
  const { vehicle, dtcs, scannedAt, scanComplete, redFlags, demo } = parsed.data;

  const car = vehicle ? `${vehicle.year} ${vehicle.make} ${vehicle.model}` : "Vehicle not identified";
  const title = vehicle?.typedByHand ? `${car} (typed in)` : car;
  const count = new Set([...dtcs.stored, ...dtcs.pending, ...dtcs.permanent]).size;
  const unread = flaggedCodesUnread(redFlags);
  const codes = unread && count === 0 ? "Fault codes not read" : `${count} fault ${count === 1 ? "code" : "codes"}`;
  const date = new Date(scannedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  // "0 fault codes" alone would mislead after a reset or a partial scan, so the card says which it was.
  const caveats = [
    ...(redFlags.some((f) => f.id === "RF-CLEARED-RECENT") ? ["Codes or battery reset recently"] : []),
    ...(scanComplete ? [] : ["Scan incomplete"]),
    ...(unread ? ["Some checks couldn't be read"] : []),
  ];

  return {
    badge: "Signed scan",
    title,
    facts: [codes, ...caveats, `Scanned ${date}`],
    demo,
    summary: [demo ? "Demo data" : "Signed scan", title, codes, ...caveats, date].join(" · "),
  };
}
