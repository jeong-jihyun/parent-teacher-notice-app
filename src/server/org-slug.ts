/** 기관 전용 입구 주소(/haessal). 최고관리자가 정한다. */
import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import * as t from "@/db/schema";
import { assertOperator, RuleError } from "./orgs";

/** 앱의 다른 화면 주소와 겹치면 안 되는 이름 */
export const RESERVED = new Set([
  "admin", "album", "announcements", "api", "calendar", "go", "letters", "login", "logout", "messages", "my", "n", "notices",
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
