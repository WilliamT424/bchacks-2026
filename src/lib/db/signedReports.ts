// signed_reports repository. The payload is stored as the exact canonical string that was signed and
// is validated with zod on write and read (it carries its own schemaVersion).
import "server-only";
import { desc, eq } from "drizzle-orm";
import { canonicalize } from "../report/canonical";
import { SignedReportPayloadSchema, type SignedReportPayload } from "../report/payload";
import { getDb, type Db } from "./client";
import { StoredDataError } from "./json";
import { signedReports } from "./schema";

export type StoredSignedReport = { reportId: string; appraisalId: string; payload: SignedReportPayload; signature: string; kid: string; createdAt: string };

export function saveSignedReport(
  r: { reportId: string; appraisalId: string; canonical: string; signature: string; kid: string; createdAt: string },
  db: Db = getDb(),
): void {
  const parsed = SignedReportPayloadSchema.parse(JSON.parse(r.canonical));
  if (canonicalize(parsed) !== r.canonical) throw new Error("signed payload is not in canonical form");
  db.insert(signedReports)
    .values({ id: r.reportId, appraisalId: r.appraisalId, payloadJson: r.canonical, signatureB64url: r.signature, kid: r.kid, createdAt: r.createdAt })
    .run();
}

// The stored row without validation, for verification: a row whose payload no longer validates is an
// answer ("modified"), not a server error. `payload` is null if the stored JSON doesn't even parse.
export function getSignedReportRaw(
  reportId: string,
  db: Db = getDb(),
): { reportId: string; payload: unknown; signature: string; kid: string; createdAt: string } | null {
  const row = db.select().from(signedReports).where(eq(signedReports.id, reportId)).get();
  if (!row) return null;
  let payload: unknown = null;
  try {
    payload = JSON.parse(row.payloadJson);
  } catch {
    payload = null;
  }
  return { reportId: row.id, payload, signature: row.signatureB64url, kid: row.kid, createdAt: row.createdAt };
}

export function getSignedReport(reportId: string, db: Db = getDb()): StoredSignedReport | null {
  const row = db.select().from(signedReports).where(eq(signedReports.id, reportId)).get();
  if (!row) return null;
  const parsed = SignedReportPayloadSchema.safeParse(JSON.parse(row.payloadJson));
  if (!parsed.success) throw new StoredDataError(`signed_reports(${reportId}): payload doesn't validate`);
  // Serve the stored bytes as parsed JSON, not the zod output, so verification sees exactly what was signed.
  return {
    reportId: row.id,
    appraisalId: row.appraisalId,
    payload: JSON.parse(row.payloadJson) as SignedReportPayload,
    signature: row.signatureB64url,
    kid: row.kid,
    createdAt: row.createdAt,
  };
}

/** Every stored report id, newest first. A dealership's phone holds few enough to check them all. */
export function signedReportIds(db: Db = getDb()): string[] {
  return db.select({ id: signedReports.id }).from(signedReports).orderBy(desc(signedReports.createdAt)).all().map((r) => r.id);
}

/** Every report id signed for one appraisal, newest first. */
export function appraisalReportIds(appraisalId: string, db: Db = getDb()): string[] {
  return db
    .select({ id: signedReports.id })
    .from(signedReports)
    .where(eq(signedReports.appraisalId, appraisalId))
    .orderBy(desc(signedReports.createdAt))
    .all()
    .map((r) => r.id);
}

/** The id of the newest report signed for an appraisal, or null if none was. */
export function latestSignedReportId(appraisalId: string, db: Db = getDb()): string | null {
  const row = db
    .select({ id: signedReports.id })
    .from(signedReports)
    .where(eq(signedReports.appraisalId, appraisalId))
    .orderBy(desc(signedReports.createdAt))
    .get();
  return row?.id ?? null;
}
