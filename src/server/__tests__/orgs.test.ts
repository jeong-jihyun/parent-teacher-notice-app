import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import * as t from "@/db/schema";
import type { Db } from "@/db";
import * as o from "../orgs";
import { addUser, makeDb } from "./testdb";

let db: Db;
let orgId: number;
let classA: number;
let classB: number;

beforeEach(async () => {
  db = await makeDb();
  await addUser(db, "op", true);
  await addUser(db, "owner");
  await addUser(db, "teacher");
  await addUser(db, "parent");
  await addUser(db, "stranger");
  orgId = await o.applyOrg(db, "owner", "햇살어린이집", "daycare");
  await o.decideOrg(db, "op", orgId, true);
  classA = await o.createClass(db, "owner", orgId, "햇살반");
  classB = await o.createClass(db, "owner", orgId, "달님반");
});

describe("기관 신청·승인", () => {
  it("승인 전에는 관리자가 아니고, 승인 후 신청자가 대표 관리자가 된다", async () => {
    const id = await o.applyOrg(db, "stranger", "별빛유치원", "kindergarten");
    expect((await o.getMembership(db, "stranger")).pending).toHaveLength(1);
    await expect(o.createClass(db, "stranger", id, "꽃반")).rejects.toThrow(o.RuleError);
    await o.decideOrg(db, "op", id, true);
    const m = await o.getMembership(db, "stranger");
    expect(m.admin[0]).toMatchObject({ orgId: id, isOwner: true });
  });
  it("운영자가 아니면 승인할 수 없다", async () => {
    const id = await o.applyOrg(db, "stranger", "별빛유치원", "kindergarten");
    await expect(o.decideOrg(db, "owner", id, true)).rejects.toThrow("운영자만");
  });
  it("기관 종류별 기본 메뉴", () => {
    expect(o.defaultFeatures("daycare").medication).toBe(true);
    expect(o.defaultFeatures("school").attendance).toBe(false);
  });
});

describe("초대 코드", () => {
  it("선생님 코드로 가입 → 반 배정 → 담당 반만 쓰기 가능", async () => {
    const code = await o.createInvite(db, "owner", orgId, "teacher");
    const r = await o.redeemInvite(db, "teacher", code.toLowerCase(), "박선생");
    expect(r.kind).toBe("teacher");
    await o.setTeacherClass(db, "owner", orgId, "teacher", classA, true);
    expect(await o.canWriteClass(db, "teacher", classA)).toBe(true);
    expect(await o.canWriteClass(db, "teacher", classB)).toBe(false);
    expect(await o.isStaff(db, "teacher", orgId)).toBe(true);
    expect(await o.canWriteClass(db, "owner", classB)).toBe(true);
  });
  it("코드는 한 번만 쓸 수 있다", async () => {
    const code = await o.createInvite(db, "owner", orgId, "teacher");
    await o.redeemInvite(db, "teacher", code, "박선생");
    await expect(o.redeemInvite(db, "stranger", code, "김선생")).rejects.toThrow("이미 쓰였어요");
  });
  it("보호자는 아이당 한 명, 한 보호자는 여러 아이", async () => {
    const c1 = await o.addChild(db, "owner", orgId, classA, "가짜아이1", "어머님");
    const c2 = await o.addChild(db, "owner", orgId, classB, "가짜아이2");
    await o.redeemInvite(db, "parent", await o.createInvite(db, "owner", orgId, "guardian", c1), "");
    await o.redeemInvite(db, "parent", await o.createInvite(db, "owner", orgId, "guardian", c2), "");
    expect((await o.getMembership(db, "parent")).guardian).toHaveLength(2);
    await expect(o.createInvite(db, "owner", orgId, "guardian", c1)).rejects.toThrow("이미 보호자");
  });
  it("관리자가 아니면 코드를 만들 수 없다", async () => {
    await expect(o.createInvite(db, "stranger", orgId, "teacher")).rejects.toThrow(o.RuleError);
  });
});

describe("사진 동의", () => {
  it("보호자·관리자만 바꿀 수 있고 기록이 남는다", async () => {
    const c = await o.addChild(db, "owner", orgId, classA, "가짜아이");
    await o.redeemInvite(db, "parent", await o.createInvite(db, "owner", orgId, "guardian", c), "");
    expect(await o.setConsent(db, "parent", c, true)).toBe("guardian");
    expect(await o.setConsent(db, "owner", c, false, "서면 동의서 철회")).toBe("admin");
    await expect(o.setConsent(db, "stranger", c, true)).rejects.toThrow(o.RuleError);
    const logs = await db.select().from(t.consentLogs).where(eq(t.consentLogs.childId, c));
    expect(logs.map((l) => l.source)).toEqual(["admin", "guardian", "admin"]);
  });
});

describe("공동 관리자·소유권", () => {
  it("대표가 선생님을 관리자로 올리고 소유권을 넘긴다", async () => {
    await o.redeemInvite(db, "teacher", await o.createInvite(db, "owner", orgId, "teacher"), "박선생");
    await o.addCoAdmin(db, "owner", orgId, "teacher", "원감");
    await expect(o.addCoAdmin(db, "teacher", orgId, "teacher", "x")).rejects.toThrow("대표 관리자만");
    await o.transferOwner(db, "owner", orgId, "teacher");
    const m = await o.getMembership(db, "teacher");
    expect(m.admin[0].isOwner).toBe(true);
    expect((await o.getMembership(db, "owner")).admin[0].isOwner).toBe(false);
  });
});
