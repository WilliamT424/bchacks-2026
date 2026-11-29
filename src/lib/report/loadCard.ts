// Reads a stored report and checks its signature for the link preview card. Any failure gives the generic card.
import "server-only";
import { getSignedReportRaw } from "../db/signedReports";
import { linkCard, type LinkCard } from "./card";
import { verifySignedReport } from "./sign";

export function loadLinkCard(reportId: string): LinkCard {
  try {
    const row = reportId.length <= 64 ? getSignedReportRaw(reportId) : null;
    if (!row) return linkCard(null);
    const { status } = verifySignedReport({ payload: row.payload, signature: row.signature, kid: row.kid });
    return linkCard({ status, payload: row.payload });
  } catch (error) {
    console.error("[link-card]", error);
    return linkCard(null);
  }
}
