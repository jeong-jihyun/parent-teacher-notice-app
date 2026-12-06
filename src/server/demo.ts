/**
 * 체험용 계정(최고관리자만): 가짜 기관 '체험어린이집'과 원장·선생님·보호자 계정을 만든다.
 * 메일 인증 없이 이메일+비밀번호로 바로 로그인할 수 있게 하고, 비밀번호는 만들 때마다 새로 정해 화면에 한 번만 보여 준다.
 * 이름·메일은 모두 가짜(@dajeong.test).
 */
import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { Db } from "@/db";
import * as t from "@/db/schema";
import * as o from "./orgs";
import { hashPassword } from "./password";

export const DEMO_ORG = "체험어린이집";
export const DEMO_SLUG = "demo-kids";
const ROLES = [
  { id: "demo-admin", name: "테스트 원장", email: "admin@dajeong.test", role: "원장(관리자)" },
  { id: "demo-teacher", name: "테스트 선생님", email: "teacher@dajeong.test", role: "선생님 · 햇살반" },
  { id: "demo-parent", name: "테스트 학부모", email: "parent@dajeong.test", role: "학부모 · 햇살반 하늘이" },
] as const;

const newPw = () => `Demo-${randomBytes(5).toString("base64url")}7`;

async function upsertUser(db: Db, u: (typeof ROLES)[number], pw: string) {
  const passwordHash = await hashPassword(pw);
  const [had] = await db.select().from(t.users).where(eq(t.users.email, u.email));
  if (had) {
    await db.update(t.users).set({ passwordHash, failedLogins: 0, lockedUntil: null }).where(eq(t.users.id, had.id));
    return had.id;
  }
  await db.insert(t.users).values({ id: u.id, name: u.name, email: u.email, passwordHash });
  return u.id;
}

export async function makeDemoAccounts(db: Db, operatorId: string) {
  await o.assertOperator(db, operatorId);
  const pws = ROLES.map(() => newPw());
  let [org] = await db.select().from(t.orgs).where(eq(t.orgs.name, DEMO_ORG));
  const fresh = !org;
  if (fresh) {
    await o.createOrgDirect(db, operatorId, DEMO_ORG, "daycare", ROLES[0].email);
    [org] = await db.select().from(t.orgs).where(eq(t.orgs.name, DEMO_ORG));
  }
  if (!org.slug) await db.update(t.orgs).set({ slug: DEMO_SLUG }).where(eq(t.orgs.id, org.id));
  await db.update(t.orgs).set({ features: { medication: true, pickup: true, attendance: true } }).where(eq(t.orgs.id, org.id));
  const ids: string[] = [];
  for (const [i, u] of ROLES.entries()) ids.push(await upsertUser(db, u, pws[i]));
  await o.claimEmailInvites(db, ids[0], ROLES[0].email);
  if (fresh) {
    const admin = ids[0];
    const sun = await o.createClass(db, admin, org.id, "햇살반");
    const moon = await o.createClass(db, admin, org.id, "달님반");
    await o.registerTeacherByEmail(db, admin, org.id, ROLES[1].email, ROLES[1].name, o.todayKst());
    await o.claimEmailInvites(db, ids[1], ROLES[1].email);
    await o.setTeacherClass(db, admin, org.id, ids[1], sun, true);
    await o.addChild(db, admin, org.id, sun, "하늘이", "엄마", true);
    await o.addChild(db, admin, org.id, sun, "바다", "아빠", false);
    await o.addChild(db, admin, org.id, moon, "별이", "보호자", true);
    const [kid] = await db.select().from(t.children).where(and(eq(t.children.classId, sun), eq(t.children.name, "하늘이")));
    await o.registerGuardianByEmail(db, admin, org.id, kid.id, ROLES[2].email);
    await o.claimEmailInvites(db, ids[2], ROLES[2].email);
  }
  return ROLES.map((u, i) => ({ role: u.role, email: u.email, password: pws[i] }));
}
