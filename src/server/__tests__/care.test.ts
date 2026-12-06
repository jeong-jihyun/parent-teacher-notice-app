import { beforeEach, describe, expect, it } from "vitest";
import sharp from "sharp";
import { MemoryPhotoStore } from "@/engine";
import type { Db } from "@/db";
import * as o from "../orgs";
import { attendanceSheet, careForDay, careFormFor, markCareDone, monthAttendance, myCareForms, saveAttendance, submitAbsence, submitCare, type CareScope } from "../care";
import { addUser, makeDb } from "./testdb";

let db: Db, store: MemoryPhotoStore, org: number, a: number, b: number, kidA: number, kidB: number;
let admin: CareScope, teacherB: CareScope, parentA: CareScope;
const T = "2026-12-07";
const sig = async () => "data:image/png;base64," + (await sharp({ create: { width: 300, height: 120, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 1 } } }).png().toBuffer()).toString("base64");
const MED = { medicine: "가짜시럽", symptom: "기침", dose: "5ml", times: "12:30", storage: "냉장", note: "" };

beforeEach(async () => {
  db = await makeDb();
  store = new MemoryPhotoStore();
  for (const u of ["op", "owner", "pa", "tb"]) await addUser(db, u, u === "op");
  org = await o.applyOrg(db, "owner", "가짜어린이집", "daycare");
  await o.decideOrg(db, "op", org, true);
  await o.setFeatures(db, "owner", org, { medication: true, pickup: true, attendance: true });
  a = await o.createClass(db, "owner", org, "햇살반");
  b = await o.createClass(db, "owner", org, "달님반");
  kidA = await o.addChild(db, "owner", org, a, "가짜아이A");
  kidB = await o.addChild(db, "owner", org, b, "가짜아이B");
  await o.redeemInvite(db, "pa", await o.createInvite(db, "owner", org, "guardian", kidA), "");
  admin = { orgId: org, userId: "owner", role: "admin", writable: [a, b], childId: null, staffName: "관리자" };
  teacherB = { orgId: org, userId: "tb", role: "teacher", writable: [b], childId: null, staffName: "달님 선생님" };
  parentA = { orgId: org, userId: "pa", role: "guardian", writable: [], childId: kidA, staffName: "" };
});

describe("투약의뢰서·귀가동의서", () => {
  it("보호자가 서명해 내고, 담당 반 선생님·관리자만 확인한다", async () => {
    await expect(submitCare(db, store, parentA, "medication", { childId: kidB, day: T, data: MED, signature: await sig(), signedName: "엄마" }, T)).rejects.toThrow("우리 아이");
    await expect(submitCare(db, store, parentA, "medication", { childId: kidA, day: T, data: { ...MED, dose: "" }, signature: await sig(), signedName: "엄마" }, T)).rejects.toThrow("용량");
    await expect(submitCare(db, store, parentA, "medication", { childId: kidA, day: "2026-12-06", data: MED, signature: await sig(), signedName: "엄마" }, T)).rejects.toThrow("오늘부터");
    const id = await submitCare(db, store, parentA, "medication", { childId: kidA, day: T, data: MED, signature: await sig(), signedName: "엄마" }, T);
    expect((await careForDay(db, teacherB, "medication", T)).length).toBe(0);
    expect((await careForDay(db, admin, "medication", T)).map((r) => r.child)).toEqual(["가짜아이A"]);
    await expect(markCareDone(db, teacherB, id, "")).rejects.toThrow("담당 반");
    expect(await careFormFor(db, teacherB, id)).toBeNull();
    await markCareDone(db, admin, id, "12:35 먹였어요");
    const [mine] = await myCareForms(db, parentA, "medication");
    expect([mine.doneName, mine.doneNote]).toEqual(["관리자", "12:35 먹였어요"]);
  });
  it("귀가동의서는 연락처 형식을 확인하고, 메뉴를 끄면 막는다", async () => {
    const P = { method: "보호자", pickupName: "가짜할머니", relation: "할머니", phone: "010-0000-0000", time: "16:30", note: "" };
    await expect(submitCare(db, store, parentA, "pickup", { childId: kidA, day: T, data: { ...P, phone: "12" }, signature: await sig(), signedName: "엄마" }, T)).rejects.toThrow("연락처는");
    await submitCare(db, store, parentA, "pickup", { childId: kidA, day: T, data: P, signature: await sig(), signedName: "엄마" }, T);
    await o.setFeatures(db, "owner", org, { medication: true, pickup: false, attendance: true });
    await expect(submitCare(db, store, parentA, "pickup", { childId: kidA, day: T, data: P, signature: await sig(), signedName: "엄마" }, T)).rejects.toThrow("쓰지 않아요");
  });
});

describe("출석부", () => {
  it("보호자 결석 알림이 출석부에 보이고, 선생님이 체크하며, 미래 날짜는 막는다", async () => {
    await submitAbsence(db, parentA, { childId: kidA, day: T, kind: "absent", reason: "감기" }, T);
    const sheet = await attendanceSheet(db, admin, a, T);
    expect(sheet.map((k) => [k.name, k.notice?.kind, k.mark])).toEqual([["가짜아이A", "absent", null]]);
    await expect(attendanceSheet(db, teacherB, a, T)).rejects.toThrow("담당 반");
    await expect(saveAttendance(db, admin, a, "2026-12-08", [{ childId: kidA, status: "absent" }], T)).rejects.toThrow("오늘이나 지난");
    await saveAttendance(db, admin, a, T, [{ childId: kidA, status: "absent", note: "감기" }], T);
    await saveAttendance(db, admin, a, T, [{ childId: kidA, status: "late" }], T);
    const m = await monthAttendance(db, admin, a, "2026-12");
    expect(m.rows.map((r) => [r.day, r.status])).toEqual([[T, "late"]]);
  });
});
