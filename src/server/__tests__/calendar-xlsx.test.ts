import { beforeEach, describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import type { Db } from "@/db";
import * as o from "../orgs";
import { eventsBetween, mealsBetween, type Scope } from "../calendar";
import { buildTemplate, importCalendar, parseWorkbook } from "../calendar-xlsx";
import { addUser, makeDb } from "./testdb";

let db: Db, org: number, a: number, b: number, admin: Scope, teacherA: Scope;
const classes = () => [{ id: a, name: "햇살반" }, { id: b, name: "달님반" }];

beforeEach(async () => {
  db = await makeDb();
  for (const u of ["op", "owner", "t"]) await addUser(db, u, u === "op");
  org = await o.applyOrg(db, "owner", "가짜어린이집", "daycare");
  await o.decideOrg(db, "op", org, true);
  a = await o.createClass(db, "owner", org, "햇살반");
  b = await o.createClass(db, "owner", org, "달님반");
  admin = { orgId: org, isAdmin: true, writable: [a, b], classes: [a, b], userId: "owner", staff: true };
  teacherA = { orgId: org, isAdmin: false, writable: [a], classes: [a, b], userId: "t", staff: true };
});

async function fill(rows: { event?: unknown[][]; major?: unknown[][]; meal?: unknown[][] }) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load((await buildTemplate("2026-12", ["햇살반", "달님반"], true)) as unknown as ArrayBuffer);
  const put = (name: string, data: unknown[][] = [], start = 2) =>
    data.forEach((r, i) => r.forEach((v, j) => (wb.getWorksheet(name)!.getCell(start + i, j + 1).value = v as ExcelJS.CellValue)));
  put("일정", rows.event);
  put("주요행사", rows.major);
  put("식단", rows.meal);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

describe("엑셀 한꺼번에 올리기", () => {
  it("양식은 식단 시트에 그 달 평일(23일)을 미리 채운다", async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await buildTemplate("2026-12", ["햇살반"], true)) as unknown as ArrayBuffer);
    expect(wb.getWorksheet("식단")!.actualRowCount - 1).toBe(23);
    expect(["안내", "일정", "주요행사", "식단"].every((n) => wb.getWorksheet(n))).toBe(true);
  });

  it("일정·주요행사·식단을 한 번에 넣고, 다시 올리면 같은 날짜는 덮어쓴다", async () => {
    const buf = await fill({
      event: [[new Date(Date.UTC(2026, 11, 10)), "", "10:00", "햇살반 소풍", "햇살반", "도시락"], ["2026-12-25", "", "", "성탄절", "전체", "", "Y"]],
      major: [["2026.12.19", "", "14:00", "재롱잔치", "", "강당"]],
      meal: [[new Date(Date.UTC(2026, 11, 1)), "현미밥, 미역국", "고구마", "5.대두"], [new Date(Date.UTC(2026, 11, 2))]],
    });
    const p = await parseWorkbook(buf, classes());
    expect(p.errors).toEqual([]);
    const r = await importCalendar(db, admin, p);
    expect(r).toMatchObject({ ok: true, msg: "일정 2건 · 주요행사 1건 · 식단 1일을 올렸어요" });
    let evs = await eventsBetween(db, admin, "2026-12-01", "2026-12-31");
    expect(evs.map((e) => [e.startsOn, e.title, e.kind, e.time])).toEqual([
      ["2026-12-10", "햇살반 소풍", "event", "10:00"],
      ["2026-12-19", "재롱잔치", "major", "14:00"],
      ["2026-12-25", "성탄절", "holiday", null],
    ]);
    // 다시 올리기: 12/10 햇살반은 바뀌고, 주요행사는 그대로
    const p2 = await parseWorkbook(await fill({ event: [["2026-12-10", "", "", "햇살반 견학", "햇살반"]], meal: [["2026-12-01", "카레라이스"]] }), classes());
    await importCalendar(db, admin, p2);
    evs = await eventsBetween(db, admin, "2026-12-01", "2026-12-31");
    expect(evs.map((e) => e.title)).toEqual(["햇살반 견학", "재롱잔치", "성탄절"]);
    expect((await mealsBetween(db, org, "2026-12-01", "2026-12-31")).map((m) => [m.day, m.lunch, m.snack])).toEqual([["2026-12-01", "카레라이스", null]]);
  });

  it("틀린 줄이 있으면 아무것도 저장하지 않고 틀린 줄을 모두 알려 준다", async () => {
    const p = await parseWorkbook(
      await fill({ event: [["12월 어느날", "", "", "소풍", "햇살반"], ["2026-12-05", "2026-12-04", "", "x", "없는반"]], meal: [["2026-12-01", "밥"]] }),
      classes(),
    );
    expect(p.errors).toEqual([
      "[일정 2번째 줄] 시작일을 2026-12-24 처럼 적어 주세요",
      "[일정 2번째 줄] 종료일을 2026-12-24 처럼 적어 주세요",
      "[일정 3번째 줄] 종료일이 시작일보다 빨라요",
      "[일정 3번째 줄] '없는반' 반을 찾을 수 없어요(목록에서 골라 주세요)",
    ]);
    expect((await importCalendar(db, admin, p)).ok).toBe(false);
    expect(await mealsBetween(db, org, "2026-12-01", "2026-12-31")).toEqual([]);
  });

  it("선생님은 담당 반만, 기관 전체는 막는다", async () => {
    const p = await parseWorkbook(await fill({ event: [["2026-12-10", "", "", "소풍", "달님반"], ["2026-12-11", "", "", "운동회", ""]] }), classes());
    const r = await importCalendar(db, teacherA, p);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors).toEqual(["2026-12-10 '소풍': 담당하지 않는 반이에요", "2026-12-11 '운동회': 기관 전체 일정은 관리자만 올릴 수 있어요(반을 골라 주세요)"]);
  });
});
