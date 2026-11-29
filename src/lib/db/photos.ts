// Condition photos repository (issue #46): dents, tires, the dashboard. The bytes are stored as uploaded and
// hashed with SHA-256, so a signed report can list each hash and a buyer can check the photo hasn't changed.
import "server-only";
import { createHash } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { getDb, type Db } from "./client";
import { newShareToken } from "./ids";
import { photos } from "./schema";

export const PHOTO_MEDIA_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type PhotoMediaType = (typeof PHOTO_MEDIA_TYPES)[number];
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const MAX_PHOTOS_PER_APPRAISAL = 12;

// Shown before taking photos.
export const PHOTO_REMINDER = "Photograph the car only: no people, faces or licence plates of other cars.";

export type PhotoMeta = { id: string; appraisalId: string; createdAt: string; mediaType: string; label: string | null; sha256: string; bytes: number };

export const sha256Hex = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");

// Photo ids are public links (the verify page loads them), so they are 128-bit random tokens.
export function savePhoto(
  appraisalId: string,
  input: { data: Buffer; mediaType: PhotoMediaType; label?: string | null; now?: Date },
  db: Db = getDb(),
): PhotoMeta {
  const row = {
    id: newShareToken(),
    appraisalId,
    createdAt: (input.now ?? new Date()).toISOString(),
    mediaType: input.mediaType,
    label: input.label ? input.label : null,
    sha256: sha256Hex(input.data),
    data: input.data,
  };
  db.insert(photos).values(row).run();
  const { data, ...meta } = row;
  return { ...meta, bytes: data.length };
}

export function listPhotos(appraisalId: string, db: Db = getDb()): PhotoMeta[] {
  return db
    .select({ id: photos.id, appraisalId: photos.appraisalId, createdAt: photos.createdAt, mediaType: photos.mediaType, label: photos.label, sha256: photos.sha256, data: photos.data })
    .from(photos)
    .where(eq(photos.appraisalId, appraisalId))
    .orderBy(asc(photos.createdAt), asc(photos.id))
    .all()
    .map(({ data, ...meta }) => ({ ...meta, bytes: data.length }));
}

export function getPhoto(id: string, db: Db = getDb()): (PhotoMeta & { data: Buffer }) | null {
  const row = db.select().from(photos).where(eq(photos.id, id)).get();
  return row ? { ...row, bytes: row.data.length } : null;
}

export function deletePhoto(appraisalId: string, id: string, db: Db = getDb()): boolean {
  return db.delete(photos).where(and(eq(photos.id, id), eq(photos.appraisalId, appraisalId))).run().changes > 0;
}
