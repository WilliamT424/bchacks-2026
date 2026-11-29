// Chat history per appraisal (chat_messages, docs/ai.md). The server is the only writer: the client sends
// one new question and never history, so it can't plant assistant turns. Server-only.
import "server-only";
import { eq, sql } from "drizzle-orm";
import { getDb, type Db } from "./client";
import { newAppraisalId } from "./ids";
import { chatMessages, type CHAT_AUDIENCES, type CHAT_ROLES, type CHAT_SOURCES } from "./schema";

export type ChatRole = (typeof CHAT_ROLES)[number];
export type ChatSource = (typeof CHAT_SOURCES)[number];
export type ChatAudience = (typeof CHAT_AUDIENCES)[number];

export type StoredChatMessage = {
  id: string;
  appraisalId: string;
  role: ChatRole;
  content: string;
  createdAt: string;
  source: ChatSource | null;
  audience: ChatAudience;
};

export function listChatMessages(appraisalId: string, db: Db = getDb()): StoredChatMessage[] {
  return db.select().from(chatMessages).where(eq(chatMessages.appraisalId, appraisalId)).orderBy(sql`rowid`).all();
}

export function addChatMessage(
  m: { appraisalId: string; role: ChatRole; content: string; source: ChatSource | null; audience: ChatAudience },
  now: Date = new Date(),
  db: Db = getDb(),
): StoredChatMessage {
  const row: StoredChatMessage = { id: newAppraisalId(now.getTime()), createdAt: now.toISOString(), ...m };
  db.insert(chatMessages).values(row).run();
  return row;
}

// Returns how many messages were removed.
export function clearChat(appraisalId: string, db: Db = getDb()): number {
  return db.delete(chatMessages).where(eq(chatMessages.appraisalId, appraisalId)).run().changes;
}
