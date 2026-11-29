// Live handover sessions (issue #162), kept in memory: they last minutes, so a server restart simply ends them.
// Nothing here is stored or signed, and nothing is sent to the car.
import "server-only";
import { randomInt } from "node:crypto";
import { newShareToken } from "../db/ids";

export const SESSION_MS = 10 * 60_000;
// How long a finished session still says "ended" or "expired" instead of "not found".
const KEEP_MS = 60 * 60_000;

export type HandoverSession = { id: string; appraisalId: string; reportId: string; code: string; expiresAt: number; ended: boolean };

// On globalThis so every route bundle sees the same sessions.
const store = globalThis as typeof globalThis & { handoverSessions?: Map<string, HandoverSession> };
const sessions = () => (store.handoverSessions ??= new Map<string, HandoverSession>());

function purge(now: number): void {
  for (const [id, s] of sessions()) if (now - s.expiresAt > KEEP_MS) sessions().delete(id);
}

export const sessionState = (s: HandoverSession, now = Date.now()): "live" | "ended" | "expired" =>
  s.ended ? "ended" : now >= s.expiresAt ? "expired" : "live";

export function endHandoverSessions(appraisalId: string): void {
  for (const s of sessions().values()) if (s.appraisalId === appraisalId) s.ended = true;
}

/** The appraisal's live session for this report, or a new one. A session for an older report ends. */
export function startHandoverSession(appraisalId: string, reportId: string, now = Date.now()): HandoverSession {
  purge(now);
  for (const s of sessions().values()) {
    if (s.appraisalId === appraisalId && s.reportId === reportId && sessionState(s, now) === "live") return s;
  }
  endHandoverSessions(appraisalId);
  const code = String(randomInt(1_000_000)).padStart(6, "0");
  const session = { id: newShareToken(), appraisalId, reportId, code, expiresAt: now + SESSION_MS, ended: false };
  sessions().set(session.id, session);
  return session;
}

export function findHandoverSession(id: string, now = Date.now()): HandoverSession | null {
  purge(now);
  return sessions().get(id) ?? null;
}
