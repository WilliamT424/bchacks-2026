// GET /api/reports/:reportId/repair-proof?before=<reportId> → 200 { proof, message } (issue #115). Compares two
// signed reports of the same car. Public like the verify page: the caller must already know both ids. Nothing is
// stored. `proof` is null, with the reason in `message`, unless both reports verify and can be compared.
import { verifiedPayload } from "@/lib/report/repairData";
import { REPAIR_REFUSALS, repairProof, repairRefusal } from "@/lib/report/repairProof";
import { handler, json, orFail } from "../../../_lib/http";

export const dynamic = "force-dynamic";

export const GET = handler<{ reportId: string }>(async (req, { reportId }) =>
  orFail("report_verification_failed", () => {
    const after = verifiedPayload(reportId);
    const before = verifiedPayload(new URL(req.url).searchParams.get("before") ?? "");
    if (!after || !before) return json({ proof: null, message: "These reports can't be compared: both have to pass verification." });
    const refusal = repairRefusal(before, after);
    if (refusal) return json({ proof: null, message: REPAIR_REFUSALS[refusal] });
    return json({ proof: repairProof(before, after), message: null });
  }),
);
