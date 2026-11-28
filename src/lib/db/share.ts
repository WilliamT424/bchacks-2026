// Share tokens (PLAN.md §5.4, §17.2): 128-bit random, expire after SHARE_TTL_DAYS, revocable.
import "server-only";
import { eq } from "drizzle-orm";
import { getDb, type Db } from "./client";
import { newShareToken } from "./ids";
import { shareTokens } from "./schema";

export type ShareToken = typeof shareTokens.$inferSelect;
export type ShareCheck = { ok: true; share: ShareToken } | { ok: false; reason: "not_found" | "expired" | "revoked" };

export function createShareToken(
  appraisalId: string,
  opts: { showOffer: boolean; ttlDays: number; now?: Date },
  db: Db = getDb(),
): ShareToken {
  const now = opts.now ?? new Date();
  const row: ShareToken = {
    token: newShareToken(),
    appraisalId,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + opts.ttlDays * 24 * 60 * 60 * 1000).toISOString(),
    revoked: 0,
    showOffer: opts.showOffer ? 1 : 0,
  };
  db.insert(shareTokens).values(row).run();
  return row;
}

// Returns false if there was no such token.
export function revokeShareToken(token: string, db: Db = getDb()): boolean {
  return db.update(shareTokens).set({ revoked: 1 }).where(eq(shareTokens.token, token)).run().changes > 0;
}

export function checkShareToken(token: string, now: Date = new Date(), db: Db = getDb()): ShareCheck {
  const share = db.select().from(shareTokens).where(eq(shareTokens.token, token)).get();
  if (!share) return { ok: false, reason: "not_found" };
  if (share.revoked) return { ok: false, reason: "revoked" };
  if (Date.parse(share.expiresAt) <= now.getTime()) return { ok: false, reason: "expired" };
  return { ok: true, share };
}
