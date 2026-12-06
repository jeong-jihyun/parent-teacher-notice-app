/**
 * 1:1 개별 알림장·문의: 아이 한 명당 대화 하나.
 * 볼 수 있는 사람: 그 아이 보호자, 그 아이 반 담임(배정된 선생님), 기관 관리자.
 */
import { and, asc, desc, eq, gt, inArray, sql } from "drizzle-orm";
import type { Db } from "@/db";
import * as t from "@/db/schema";
import { RuleError } from "./orgs";

export type DmScope = { orgId: number; userId: string; role: "guardian" | "teacher" | "admin"; writable: number[]; childId: number | null; name: string };

async function childOf(db: Db, s: DmScope, childId: number) {
  const [c] = await db.select().from(t.children).where(and(eq(t.children.id, childId), eq(t.children.orgId, s.orgId)));
  if (!c) return null;
  if (s.role === "admin") return c;
  if (s.role === "teacher") return s.writable.includes(c.classId) ? c : null;
  return c.guardianUserId === s.userId && s.childId === childId ? c : null;
}

export async function canSeeDm(db: Db, s: DmScope, childId: number) {
  return !!(await childOf(db, s, childId));
}

export async function sendDm(db: Db, s: DmScope, childId: number, bodyIn: string) {
  const c = await childOf(db, s, childId);
  if (!c) throw new RuleError("이 대화에는 글을 쓸 수 없어요");
  const body = bodyIn.trim();
  if (!body) throw new RuleError("내용을 적어 주세요");
  if ([...body].length > 1000) throw new RuleError("한 번에 1,000자까지 보낼 수 있어요");
  const [m] = await db.insert(t.dmMessages).values({ orgId: s.orgId, childId, senderId: s.userId, senderRole: s.role, senderName: s.name, body }).returning();
  await markDmRead(db, s.userId, childId, m.createdAt);
  return m.id;
}

export async function dmThread(db: Db, s: DmScope, childId: number) {
  const c = await childOf(db, s, childId);
  if (!c) return null;
  const messages = await db.select().from(t.dmMessages).where(eq(t.dmMessages.childId, childId)).orderBy(asc(t.dmMessages.createdAt), asc(t.dmMessages.id));
  return { child: c, messages };
}

export async function markDmRead(db: Db, userId: string, childId: number, at = new Date().toISOString()) {
  await db.insert(t.dmReads).values({ childId, userId, lastReadAt: at }).onConflictDoUpdate({ target: [t.dmReads.childId, t.dmReads.userId], set: { lastReadAt: at } });
}

/** 대화 목록(교직원): 볼 수 있는 아이 전원 + 마지막 글 + 안 읽은 수 */
export async function dmInbox(db: Db, s: DmScope) {
  if (s.role === "guardian") throw new RuleError("보호자는 우리 아이 대화로 바로 들어가요");
  const where = s.role === "admin" ? eq(t.children.orgId, s.orgId) : s.writable.length ? and(eq(t.children.orgId, s.orgId), inArray(t.children.classId, s.writable)) : sql`false`;
  const kids = await db
    .select({ id: t.children.id, name: t.children.name, classId: t.children.classId, guardianTitle: t.children.guardianTitle, linked: t.children.guardianUserId })
    .from(t.children)
    .where(and(where, eq(t.children.active, true)))
    .orderBy(asc(t.children.name));
  if (!kids.length) return [];
  const ids = kids.map((k) => k.id);
  const last = await db
    .selectDistinctOn([t.dmMessages.childId], { childId: t.dmMessages.childId, body: t.dmMessages.body, createdAt: t.dmMessages.createdAt, senderRole: t.dmMessages.senderRole })
    .from(t.dmMessages)
    .where(inArray(t.dmMessages.childId, ids))
    .orderBy(t.dmMessages.childId, desc(t.dmMessages.createdAt));
  const unread = await unreadByChild(db, s.userId, ids);
  const lastBy = new Map(last.map((l) => [l.childId, l]));
  return kids
    .map((k) => ({ ...k, linked: !!k.linked, last: lastBy.get(k.id) ?? null, unread: unread.get(k.id) ?? 0 }))
    .sort((a, b) => (b.last?.createdAt ?? "").localeCompare(a.last?.createdAt ?? "") || a.name.localeCompare(b.name, "ko"));
}

/** 아이별로 내가 아직 안 읽은 남의 글 수 */
export async function unreadByChild(db: Db, userId: string, childIds: number[]) {
  if (!childIds.length) return new Map<number, number>();
  const reads = await db.select().from(t.dmReads).where(and(eq(t.dmReads.userId, userId), inArray(t.dmReads.childId, childIds)));
  const readAt = new Map(reads.map((r) => [r.childId, r.lastReadAt]));
  const out = new Map<number, number>();
  for (const cid of childIds) {
    const since = readAt.get(cid);
    const [r] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(t.dmMessages)
      .where(and(eq(t.dmMessages.childId, cid), sql`${t.dmMessages.senderId} is distinct from ${userId}`, since ? gt(t.dmMessages.createdAt, since) : sql`true`));
    if (r.n) out.set(cid, r.n);
  }
  return out;
}

