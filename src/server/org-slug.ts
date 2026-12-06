/** 기관 전용 입구 주소(/haessal). 최고관리자가 정한다. */
import { and, desc, eq } from "drizzle-orm";
import type { Db } from "@/db";
import * as t from "@/db/schema";
import { assertOperator, RuleError } from "./orgs";

/** 앱의 다른 화면 주소와 겹치면 안 되는 이름 */
export const RESERVED = new Set([
  "admin", "album", "announcements", "api", "attendance", "calendar", "care", "go", "medication", "pickup", "welcome", "letters", "login", "logout", "messages", "my", "n", "notices",
  "operator", "reset", "signup", "start", "illust", "icon", "favicon", "apple-icon", "robots", "sitemap", "manifest", "static", "public", "www", "app",
]);

export function cleanSlug(raw: string) {
  const s = raw.trim().toLowerCase();
  if (!/^[a-z][a-z0-9-]{2,29}$/.test(s) || s.endsWith("-") || s.includes("--"))
    throw new RuleError("주소 이름은 영어 소문자로 시작하는 3~30자(영어 소문자·숫자·-)로 적어 주세요. 예: haessal");
  if (RESERVED.has(s)) throw new RuleError(`'${s}'는 앱이 쓰는 주소라 쓸 수 없어요`);
  return s;
}

export async function setOrgSlug(db: Db, operatorId: string, orgId: number, raw: string) {
  await assertOperator(db, operatorId);
  const slug = raw.trim() ? cleanSlug(raw) : null;
  if (slug) {
    const [other] = await db.select({ id: t.orgs.id }).from(t.orgs).where(eq(t.orgs.slug, slug));
    if (other && other.id !== orgId) throw new RuleError(`'${slug}'는 다른 기관이 쓰고 있어요`);
  }
  await db.update(t.orgs).set({ slug }).where(eq(t.orgs.id, orgId));
  return slug;
}

export async function orgBySlug(db: Db, raw: string) {
  const slug = raw.toLowerCase();
  if (!/^[a-z][a-z0-9-]{2,29}$/.test(slug)) return null;
  const [o] = await db.select().from(t.orgs).where(eq(t.orgs.slug, slug));
  return o && o.status === "active" ? o : null;
}

/** 전용 입구로 들어온 사람이 그 기관에서 가진 자리(관리자 > 선생님 > 보호자) */
export function pickContext(m: { admin: { orgId: number }[]; teacher: { orgId: number }[]; guardian: { orgId: number; childId: number }[] }, orgId: number) {
  if (m.admin.some((a) => a.orgId === orgId)) return `admin:${orgId}`;
  if (m.teacher.some((x) => x.orgId === orgId)) return `teacher:${orgId}`;
  const g = m.guardian.find((x) => x.orgId === orgId);
  return g ? `guardian:${g.childId}` : null;
}

/** 비회원에게 보이는 공지: 외부 공개로 체크한 공지만 */
export async function publicNotices(db: Db, orgId: number, limit = 30) {
  return db
    .select({ id: t.notices.id, title: t.notices.title, body: t.notices.body, createdAt: t.notices.createdAt, important: t.notices.important })
    .from(t.notices)
    .where(and(eq(t.notices.orgId, orgId), eq(t.notices.kind, "announcement"), eq(t.notices.isPublic, true)))
    .orderBy(desc(t.notices.createdAt))
    .limit(limit);
}

export async function publicNotice(db: Db, orgId: number, id: number) {
  const [n] = await db
    .select({ id: t.notices.id, title: t.notices.title, body: t.notices.body, items: t.notices.items, createdAt: t.notices.createdAt, author: t.notices.author })
    .from(t.notices)
    .where(and(eq(t.notices.id, id), eq(t.notices.orgId, orgId), eq(t.notices.kind, "announcement"), eq(t.notices.isPublic, true)));
  return n ?? null;
}
