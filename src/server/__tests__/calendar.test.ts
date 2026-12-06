import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db";
import * as o from "../orgs";
import { addEvent, deleteEvent, eventsBetween, mealsBetween, parseMealPaste, saveMeal, type Scope } from "../calendar";
import { addUser, makeDb } from "./testdb";

let db: Db, org: number, a: number, b: number, admin: Scope, teacherA: Scope, parentB: Scope;

beforeEach(async () => {
  db = await makeDb();
  for (const u of ["op", "owner", "t"]) await addUser(db, u, u === "op");
  org = await o.applyOrg(db, "owner", "가짜어린이집", "daycare");
  await o.decideOrg(db, "op", org, true);
  a = await o.createClass(db, "owner", org, "햇살반");
  b = await o.createClass(db, "owner", org, "달님반");
  admin = { orgId: org, isAdmin: true, writable: [a, b], classes: [a, b], userId: "owner", staff: true };
  teacherA = { orgId: org, isAdmin: false, writable: [a], classes: [a, b], userId: "t", staff: true };
  parentB = { orgId: org, isAdmin: false, writable: [], classes: [b], userId: "p", staff: false };
});

describe("일정", () => {
  it("기관 전체는 관리자만, 반 일정은 담당 선생님만, 보호자는 자기 반·기관 일정만 본다", async () => {
    await addEvent(db, admin, { title: "성탄절 휴원", startsOn: "2026-12-25", kind: "holiday" });
    await expect(addEvent(db, teacherA, { title: "x", startsOn: "2026-12-01" })).rejects.toThrow("관리자만");
    await addEvent(db, teacherA, { title: "햇살반 소풍", startsOn: "2026-12-10", classId: a, time: "10:00" });
    await expect(addEvent(db, teacherA, { title: "달님반", startsOn: "2026-12-11", classId: b })).rejects.toThrow("이 반");
    await addEvent(db, admin, { title: "달님반 발표회", startsOn: "2026-12-20", endsOn: "2026-12-21", classId: b });
    const seen = (await eventsBetween(db, parentB, "2026-12-01", "2026-12-31")).map((e) => e.title);
    expect(seen).toEqual(["달님반 발표회", "성탄절 휴원"]);
    await expect(addEvent(db, admin, { title: "y", startsOn: "2026-12-05", endsOn: "2026-12-04" })).rejects.toThrow("빨라요");
  });
  it("다른 반 일정은 지울 수 없다", async () => {
    const id = await addEvent(db, admin, { title: "달님반 발표회", startsOn: "2026-12-20", classId: b });
    await expect(deleteEvent(db, teacherA, id)).rejects.toThrow("고칠 수 없어요");
    await deleteEvent(db, admin, id);
  });
});

describe("식단", () => {
  it("엑셀에서 복사한 한 달 식단을 날짜별로 넣고, 비우면 지운다", async () => {
    const rows = parseMealPaste("1\t현미밥, 미역국\t고구마\t5.대두\n12/2 | 카레라이스 | 우유 | 2.우유\n2026-12-03\t비빔밥", 2026, 12);
    expect(rows.map((r) => r.day)).toEqual(["2026-12-01", "2026-12-02", "2026-12-03"]);
    for (const r of rows) await saveMeal(db, teacherA, r);
    await expect(saveMeal(db, parentB, rows[0])).rejects.toThrow("선생님·관리자만");
    await saveMeal(db, admin, { day: "2026-12-03", lunch: "", snack: "" });
    const m = await mealsBetween(db, org, "2026-12-01", "2026-12-31");
    expect(m.map((x) => [x.day, x.lunch, x.allergy])).toEqual([["2026-12-01", "현미밥, 미역국", "5.대두"], ["2026-12-02", "카레라이스", "2.우유"]]);
    expect(() => parseMealPaste("어제 김밥", 2026, 12)).toThrow("날짜");
  });
});
