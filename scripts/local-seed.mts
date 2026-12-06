/**
 * 로컬 시험 환경 만들기: .local/db(PGlite)에 스키마를 맞추고 체험용 기관·반·선생님·보호자를 넣는다.
 * 비밀번호는 매번 새로 만들어 .local/test-accounts.txt 에만 적는다(저장소에 올리지 않음). 이름·이메일은 모두 가짜.
 */
import { randomBytes } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import * as t from "../src/db/schema";
import type { Db } from "../src/db";
import * as o from "../src/server/orgs";
import { hashPassword } from "../src/server/password";

const dir = ".local/db";
rmSync(".local", { recursive: true, force: true });
mkdirSync(".local", { recursive: true });
const db = drizzle({ client: new PGlite(dir), schema: t, casing: "snake_case" }) as unknown as Db;
await migrate(db as never, { migrationsFolder: "./drizzle" });

const pw = () => `Test-${randomBytes(6).toString("base64url")}9`;
const accounts: string[] = [];
async function user(id: string, name: string, email: string, op = false) {
  const p = pw();
  await db.insert(t.users).values({ id, name, email, isOperator: op, passwordHash: await hashPassword(p) });
  accounts.push(`${name}\t${email}\t${p}`);
  await o.claimEmailInvites(db, id, email);
  return id;
}

await user("u-op", "시험 최고관리자", "operator@dajeong.test", true);
const org = await o.createOrgDirect(db, "u-op", "체험어린이집", "daycare", "admin@dajeong.test");
const orgId = typeof org === "number" ? org : (await db.select().from(t.orgs).where(eq(t.orgs.name, "체험어린이집")))[0].id;
await db.update(t.orgs).set({ slug: "demo-kids", features: { medication: true, pickup: true, attendance: true } }).where(eq(t.orgs.id, orgId));
await user("u-admin", "시험 원장", "admin@dajeong.test");
const sun = await o.createClass(db, "u-admin", orgId, "햇살반");
const moon = await o.createClass(db, "u-admin", orgId, "달님반");
await o.registerTeacherByEmail(db, "u-admin", orgId, "teacher@dajeong.test", "시험 선생님", "2026-03-02");
await user("u-teacher", "시험 선생님", "teacher@dajeong.test");
await o.setTeacherClass(db, "u-admin", orgId, "u-teacher", sun, true);
const k1 = await o.addChild(db, "u-admin", orgId, sun, "가짜아이", "엄마", true);
await o.addChild(db, "u-admin", orgId, sun, "샘플이", "아빠", false);
await o.addChild(db, "u-admin", orgId, moon, "예시아이", "보호자", true);
const childId = typeof k1 === "number" ? k1 : (await db.select().from(t.children).where(eq(t.children.name, "가짜아이")))[0].id;
await o.registerGuardianByEmail(db, "u-admin", orgId, childId, "parent@dajeong.test");
await user("u-parent", "시험 보호자", "parent@dajeong.test");

writeFileSync(".local/test-accounts.txt", "이름\t이메일\t비밀번호\n" + accounts.join("\n") + "\n");
console.log("[local-seed] 완료: 계정", accounts.length, "개 → .local/test-accounts.txt");
process.exit(0);
