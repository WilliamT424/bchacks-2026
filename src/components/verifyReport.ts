// Checks a stored report by id: on the server, and again on this device where WebCrypto exists.
import { SignedReportPayloadSchema, type SignedReportPayload } from "@/lib/report/payload";
import { checkReportInBrowser, type PublicJwk } from "@/lib/report/verifyBrowser";
import { api } from "./api";
import type { Verdict } from "./VerifyBanner";

type ServerCheck = Verdict & { report?: { payload: unknown; signature: string; kid: string } };

export type VerifyResult = { verdict: Verdict; report: SignedReportPayload | null; checkedOnDevice: boolean };

export async function verifyReport(reportId: string): Promise<VerifyResult> {
  const server = await api<ServerCheck>(`/reports/${encodeURIComponent(reportId)}/verify`);
  let verdict: Verdict = server;
  let checkedOnDevice = false;
  // WebCrypto only exists on https and localhost; without it the server's answer stands.
  if (server.report && globalThis.crypto?.subtle) {
    try {
      const key = await api<{ kid: string; jwk: PublicJwk }>("/report-key");
      const device = await checkReportInBrowser(server.report, key);
      checkedOnDevice = true;
      // A pass needs both checks to agree.
      if (server.status === "verified") verdict = device;
    } catch {
      checkedOnDevice = false;
    }
  }
  const parsed = SignedReportPayloadSchema.safeParse(server.report?.payload);
  return { verdict, report: parsed.success ? parsed.data : null, checkedOnDevice };
}
