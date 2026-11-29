// GET /api/handover/:sessionId → { state, code?, secondsLeft?, reportId?, summary? } (public, issue #162).
// Both phones read this, so they show the same check code and scan. Only a live session whose report still
// verifies carries any of them.
import { getSignedReportRaw } from "@/lib/db/signedReports";
import { findHandoverSession, sessionState } from "@/lib/report/handoverSession";
import { handoverSummary, type HandoverAnswer } from "@/lib/report/handoverView";
import { SignedReportPayloadSchema } from "@/lib/report/payload";
import { verifySignedReport } from "@/lib/report/sign";
import { handler, json, orFail } from "../../_lib/http";

export const dynamic = "force-dynamic";

const answer = (body: HandoverAnswer) => json(body);

export const GET = handler<{ sessionId: string }>(async (_req, { sessionId }) =>
  orFail("report_verification_failed", () => {
    const now = Date.now();
    const session = findHandoverSession(sessionId, now);
    if (!session) return answer({ state: "not_found" });
    const state = sessionState(session, now);
    if (state !== "live") return answer({ state });

    // A deleted appraisal takes its report with it, which ends the session.
    const row = getSignedReportRaw(session.reportId);
    const verified = row && verifySignedReport({ payload: row.payload, signature: row.signature, kid: row.kid }).status === "verified";
    const parsed = verified ? SignedReportPayloadSchema.safeParse(row.payload) : null;
    if (!parsed?.success) return answer({ state: "ended" });

    return answer({
      state: "live",
      code: session.code,
      secondsLeft: Math.ceil((session.expiresAt - now) / 1000),
      reportId: session.reportId,
      summary: handoverSummary(parsed.data),
    });
  }),
);
