// @vitest-environment node
// Protects condition photos in signed reports (issue #46): upload, list and serve, the hash in the signed
// payload, the verify-page check (match, changed after swapping the stored bytes, missing after a delete),
// older reports without photos, validation, limits and the PIN.

import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DELETE as deletePhotoRoute } from "@/app/api/appraisals/[id]/photos/[photoId]/route";
import { GET as listRoute, POST as uploadRoute } from "@/app/api/appraisals/[id]/photos/route";
import { POST as issueRoute } from "@/app/api/appraisals/[id]/report/route";
import { POST as demoAppraisalRoute } from "@/app/api/demo/appraisals/route";
import { GET as photoRoute } from "@/app/api/photos/[photoId]/route";
import { GET as reportPhotosRoute } from "@/app/api/reports/[reportId]/photos/route";
import { GET as verifyByIdRoute } from "@/app/api/reports/[reportId]/verify/route";
import { config } from "@/lib/config";
import { closeDb, getDb } from "@/lib/db/client";
import { sha256Hex } from "@/lib/db/photos";
import { photos } from "@/lib/db/schema";
import type { SignedReportPayload } from "@/lib/report/payload";
import { ctx, noParams, readBody, request } from "../helpers/api";

beforeEach(() => closeDb());
afterEach(() => {
  config.APP_PIN = undefined;
});

// A tiny fake "JPEG": the server stores and hashes bytes, it doesn't decode images.
const bytes = (seed: number) => Buffer.from(Array.from({ length: 300 }, (_, i) => (i * 31 + seed) % 256));
type Photo = { id: string; sha256: string; url: string; label: string | null };
type Checked = { status: string; photos: Array<{ id: string; status: string; url: string | null }> };

const hero = async () =>
  (await readBody<{ id: string }>(await demoAppraisalRoute(request("POST", "/api/demo/appraisals", { scenarioId: "cleared-jetta" }), noParams))).id;
const upload = (id: string, body: unknown, headers: Record<string, string> = {}) =>
  uploadRoute(request("POST", `/api/appraisals/${id}/photos`, body, headers), ctx({ id }));
const issue = async (id: string) =>
  readBody<{ reportId: string; payload: SignedReportPayload }>(await issueRoute(request("POST", `/api/appraisals/${id}/report`), ctx({ id })));
const check = async (reportId: string) =>
  readBody<Checked>(await reportPhotosRoute(request("GET", `/api/reports/${reportId}/photos`), ctx({ reportId })));

describe("condition photos", () => {
  it("are stored with their hash, listed, served and signed into the report", async () => {
    const id = await hero();
    const res = await upload(id, { image: bytes(1).toString("base64"), mediaType: "image/jpeg", label: "Front left tire" });
    expect(res.status).toBe(201);
    const photo = await readBody<Photo & { reminder: string }>(res);
    expect(photo).toMatchObject({ sha256: sha256Hex(bytes(1)), label: "Front left tire", url: `/api/photos/${photo.id}` });
    expect(photo.reminder).toMatch(/no people/);

    const list = await readBody<{ photos: Photo[] }>(await listRoute(request("GET", `/api/appraisals/${id}/photos`), ctx({ id })));
    expect(list.photos.map((p) => p.id)).toEqual([photo.id]);

    const served = await photoRoute(request("GET", photo.url), ctx({ photoId: photo.id }));
    expect(served.headers.get("content-type")).toBe("image/jpeg");
    expect(Buffer.from(await served.arrayBuffer()).equals(bytes(1))).toBe(true);

    const r = await issue(id);
    expect(r.payload.photos).toEqual([{ id: photo.id, sha256: photo.sha256, mediaType: "image/jpeg", label: "Front left tire" }]);
    const verified = await readBody<{ status: string }>(await verifyByIdRoute(request("GET", `/api/reports/${r.reportId}/verify`), ctx({ reportId: r.reportId })));
    expect(verified.status).toBe("verified");
    expect(await check(r.reportId)).toEqual({ status: "verified", photos: [expect.objectContaining({ id: photo.id, status: "match" })] });
  });

  it("swapping a stored photo makes its check fail, and a deleted one shows as missing", async () => {
    const id = await hero();
    const a = await readBody<Photo>(await upload(id, { image: bytes(1).toString("base64"), mediaType: "image/jpeg" }));
    const b = await readBody<Photo>(await upload(id, { image: bytes(2).toString("base64"), mediaType: "image/png" }));
    const r = await issue(id);

    getDb().update(photos).set({ data: bytes(9) }).where(eq(photos.id, a.id)).run();
    expect((await deletePhotoRoute(request("DELETE", `/api/appraisals/${id}/photos/${b.id}`), ctx({ id, photoId: b.id }))).status).toBe(204);

    const result = await check(r.reportId);
    expect(result.photos.map((p) => [p.id, p.status])).toEqual([
      [a.id, "changed"],
      [b.id, "missing"],
    ]);
    expect(result.photos[1].url).toBeNull();
  });

  it("a report without photos has no photos field, and unknown reports check nothing", async () => {
    const id = await hero();
    const r = await issue(id);
    expect("photos" in r.payload).toBe(false);
    expect(await check(r.reportId)).toEqual({ status: "verified", photos: [] });
    expect(await check("nope")).toEqual({ status: "not_found", photos: [] });
  });

  it("validates uploads, caps the count, and needs the PIN", async () => {
    const id = await hero();
    const good = { image: bytes(1).toString("base64"), mediaType: "image/jpeg" };
    expect((await upload(id, { ...good, mediaType: "image/gif" })).status).toBe(400);
    expect((await upload(id, { ...good, image: `data:image/jpeg;base64,${good.image}` })).status).toBe(400);
    expect((await upload("missing", good)).status).toBe(404);
    for (let i = 0; i < 12; i++) expect((await upload(id, good)).status).toBe(201);
    expect((await upload(id, good)).status).toBe(400);
    config.APP_PIN = "4321";
    expect((await upload(id, good)).status).toBe(401);
    expect((await listRoute(request("GET", `/api/appraisals/${id}/photos`), ctx({ id }))).status).toBe(401);
  });
});
