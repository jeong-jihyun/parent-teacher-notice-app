import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db";
import * as o from "../orgs";
import { canSeeDm, dmInbox, dmThread, markDmRead, sendDm, unreadByChild, type DmScope } from "../dm";
import { addUser, makeDb } from "./testdb";

let db: Db, org: number, a: number, b: number, kidA: number, kidB: number;
let admin: DmScope, tA: DmScope, pA: DmScope, pB: DmScope;

beforeEach(async () => {
  db = await makeDb();
  for (const u of ["op", "owner", "t", "pa", "pb"]) await addUser(db, u, u === "op");
  org = await o.applyOrg(db, "owner", "가짜어린이집", "daycare");
  await o.decideOrg(db, "op", org, true);
  a = await o.createClass(db, "owner", org, "햇살반");
  b = await o.createClass(db, "owner", org, "달님반");
  kidA = await o.addChild(db, "owner", org, a, "가짜아이A");
  kidB = await o.addChild(db, "owner", org, b, "가짜아이B");
  await o.redeemInvite(db, "pa", await o.createInvite(db, "owner", org, "guardian", kidA), "");
  await o.redeemInvite(db, "pb", await o.createInvite(db, "owner", org, "guardian", kidB), "");
  admin = { orgId: org, userId: "owner", role: "admin", writable: [a, b], childId: null, name: "원장" };
  tA = { orgId: org, userId: "t", role: "teacher", writable: [a], childId: null, name: "박선생" };
  pA = { orgId: org, userId: "pa", role: "guardian", writable: [], childId: kidA, name: "가짜아이A 어머님" };
  pB = { orgId: org, userId: "pb", role: "guardian", writable: [], childId: kidB, name: "가짜아이B 아버님" };
});

describe("1:1 대화", () => {
  it("보호자·담임·관리자만 보고 쓰며, 다른 반·다른 집은 막힌다", async () => {
    await sendDm(db, pA, kidA, "내일 병원 들렀다 늦게 등원해요");
    await sendDm(db, tA, kidA, "네, 알겠습니다");
    expect(await canSeeDm(db, admin, kidA)).toBe(true);
    expect(await canSeeDm(db, pB, kidA)).toBe(false);
    expect(await canSeeDm(db, tA, kidB)).toBe(false);
    await expect(sendDm(db, tA, kidB, "x")).rejects.toThrow("쓸 수 없어요");
    await expect(sendDm(db, pB, kidA, "x")).rejects.toThrow("쓸 수 없어요");
    expect((await dmThread(db, admin, kidA))!.messages.map((m) => m.senderRole)).toEqual(["guardian", "teacher"]);
  });
  it("안 읽은 수는 남이 쓴 글만 세고, 읽으면 사라진다", async () => {
    await sendDm(db, pA, kidA, "문의 1");
    await sendDm(db, pA, kidA, "문의 2");
    expect((await unreadByChild(db, "t", [kidA])).get(kidA)).toBe(2);
    expect((await unreadByChild(db, "pa", [kidA])).get(kidA)).toBeUndefined();
    await markDmRead(db, "t", kidA);
    expect((await unreadByChild(db, "t", [kidA])).get(kidA)).toBeUndefined();
    const inbox = await dmInbox(db, tA);
    expect(inbox.map((k) => k.name)).toEqual(["가짜아이A"]);
    expect(inbox[0].last?.body).toBe("문의 2");
    expect((await dmInbox(db, admin)).length).toBe(2);
  });
});
