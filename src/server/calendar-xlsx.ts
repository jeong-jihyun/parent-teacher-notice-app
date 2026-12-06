/**
 * 일정·식단·주요행사 엑셀 양식 만들기와 한꺼번에 올리기.
 * 한 파일에 시트 3개(일정·주요행사·식단). 같은 날짜(같은 반)는 덮어쓴다.
 * 한 줄이라도 틀리면 아무것도 저장하지 않고 틀린 줄을 모두 알려 준다.
 */
import ExcelJS from "exceljs";
import { and, eq, inArray, isNull } from "drizzle-orm";
import type { Db } from "@/db";
import * as t from "@/db/schema";
import { RuleError } from "./orgs";
import type { Scope } from "./calendar";

export const SHEETS = { event: "일정", major: "주요행사", meal: "식단" } as const;
const ALL = "전체";
const MAX_ROWS = 500;
const EV_HEAD = ["시작일*", "종료일", "시각", "제목*", "반", "메모", "휴원(Y)"];
const MJ_HEAD = ["시작일*", "종료일", "시각", "행사명*", "반", "메모"];
const ML_HEAD = ["날짜*", "점심", "간식", "알레르기"];

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

/** 양식: 고른 달의 평일 날짜를 식단 시트에 미리 채운다 */
export async function buildTemplate(month: string, classNames: string[], allowAll: boolean) {
  const wb = new ExcelJS.Workbook();
  const [y, m] = month.split("-").map(Number);
  const opts = [...(allowAll ? [ALL] : []), ...classNames];

  const guide = wb.addWorksheet("안내");
  guide.columns = [{ width: 100 }];
  [
    "다정한 알림장 · 일정/주요행사/식단 한꺼번에 올리기 양식",
    "",
    "1. '일정', '주요행사', '식단' 시트에 한 줄에 하루(또는 한 행사)씩 적어 주세요. * 표시는 꼭 적어야 해요.",
    "2. 날짜는 2026-12-24 처럼 적거나 엑셀 날짜로 넣어 주세요. 시각은 10:00 처럼 적어요.",
    `3. '반' 칸은 목록에서 고르세요. ${allowAll ? "비워 두거나 '전체'를 고르면 기관 전체 일정이에요." : "선생님은 담당 반만 고를 수 있어요."}`,
    "4. 주요행사는 달력에 ★로 크게 보이고, 홈 화면에 '다가오는 행사'로 나와요.",
    "5. 같은 날짜(같은 반)에 이미 있는 일정·행사·식단은 올린 내용으로 바뀌어요(덮어쓰기).",
    "6. 틀린 줄이 하나라도 있으면 아무것도 저장하지 않고 틀린 줄을 알려 드려요. 고쳐서 다시 올리면 돼요.",
    "7. 쓰지 않는 시트는 비워 두면 돼요. 머리줄(1번째 줄)은 지우지 마세요.",
  ].forEach((txt, i) => {
    const c = guide.getCell(i + 1, 1);
    c.value = txt;
    if (i === 0) c.font = { bold: true, size: 14 };
  });

  const lists = wb.addWorksheet("반목록", { state: "veryHidden" });
  opts.forEach((o, i) => (lists.getCell(i + 1, 1).value = o));
  const listRef = `'반목록'!$A$1:$A$${Math.max(1, opts.length)}`;

  const head = (ws: ExcelJS.Worksheet, cols: string[], widths: number[]) => {
    ws.columns = cols.map((h, i) => ({ header: h, width: widths[i] }));
    const r = ws.getRow(1);
    r.font = { bold: true, color: { argb: "FFFFFFFF" } };
    r.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF12868A" } };
    ws.views = [{ state: "frozen", ySplit: 1 }];
  };
  const prep = (ws: ExcelJS.Worksheet, classCol: number | null, rows = 200) => {
    for (let r = 2; r <= rows + 1; r++) {
      for (const col of [1, 2]) ws.getCell(r, col).numFmt = "yyyy-mm-dd";
      if (classCol && opts.length) ws.getCell(r, classCol).dataValidation = { type: "list", allowBlank: true, formulae: [listRef] };
    }
  };

  const ev = wb.addWorksheet(SHEETS.event);
  head(ev, EV_HEAD, [13, 13, 8, 30, 12, 30, 9]);
  prep(ev, 5);
  for (let r = 2; r <= 201; r++) ev.getCell(r, 7).dataValidation = { type: "list", allowBlank: true, formulae: ['"Y"'] };

  const mj = wb.addWorksheet(SHEETS.major);
  head(mj, MJ_HEAD, [13, 13, 8, 30, 12, 30]);
  prep(mj, 5, 100);

  const ml = wb.addWorksheet(SHEETS.meal);
  head(ml, ML_HEAD, [13, 50, 30, 24]);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  let r = 2;
  for (let d = 1; d <= last; d++) {
    const dt = new Date(Date.UTC(y, m - 1, d));
    const wd = dt.getUTCDay();
    if (wd === 0 || wd === 6) continue;
    const c = ml.getCell(r++, 1);
    c.value = dt;
    c.numFmt = "yyyy-mm-dd (aaa)";
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

// ===== 읽기 =====
function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return ymd(v);
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((x) => x.text).join("").trim();
    if ("text" in v) return String(v.text).trim();
    if ("result" in v) return cellText(v.result as ExcelJS.CellValue);
    return "";
  }
  return String(v).trim();
}

function cellDate(v: ExcelJS.CellValue): string | null {
  if (v instanceof Date) return ymd(v);
  if (typeof v === "number" && v > 20000 && v < 80000) return ymd(new Date(Date.UTC(1899, 11, 30) + v * 86400000));
  const s = cellText(v);
  const m = s.match(/^(\d{4})[-./년\s]+(\d{1,2})[-./월\s]+(\d{1,2})/);
  if (!m) return null;
  const d = `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`;
  const p = new Date(`${d}T00:00:00Z`);
  return Number.isNaN(p.getTime()) || ymd(p) !== d ? null : d;
}

function cellTime(v: ExcelJS.CellValue): string | null | "bad" {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date) return `${pad(v.getUTCHours())}:${pad(v.getUTCMinutes())}`;
  if (typeof v === "number" && v >= 0 && v < 1) {
    const min = Math.round(v * 1440);
    return `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
  }
  const s = cellText(v);
  if (!s) return null;
  const m = s.match(/^(\d{1,2})[:시]\s*(\d{2})?/);
  if (!m || +m[1] > 23) return "bad";
  return `${pad(+m[1])}:${m[2] ?? "00"}`;
}

type EvRow = { title: string; startsOn: string; endsOn: string; time: string | null; note: string | null; classId: number | null; kind: "event" | "holiday" | "major" };
type MealRow = { day: string; lunch: string | null; snack: string | null; allergy: string | null };
export type Parsed = { events: EvRow[]; meals: MealRow[]; errors: string[] };

export async function parseWorkbook(buf: ArrayBuffer | Buffer, classes: { id: number; name: string }[]): Promise<Parsed> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buf as ArrayBuffer);
  } catch {
    throw new RuleError("엑셀 파일(.xlsx)을 읽을 수 없어요. 내려받은 양식에 적어서 올려 주세요");
  }
  const errors: string[] = [];
  const events: EvRow[] = [];
  const meals: MealRow[] = [];
  const byName = new Map(classes.map((c) => [c.name.replace(/\s/g, ""), c.id]));
  let count = 0;
  const found = [SHEETS.event, SHEETS.major, SHEETS.meal].filter((n) => wb.getWorksheet(n));
  if (!found.length) throw new RuleError("양식의 '일정', '주요행사', '식단' 시트를 찾지 못했어요. 내려받은 양식을 써 주세요");

  for (const [sheet, kind] of [[SHEETS.event, "event"], [SHEETS.major, "major"]] as const) {
    const ws = wb.getWorksheet(sheet);
    if (!ws) continue;
    ws.eachRow((row, n) => {
      if (n === 1) return;
      const v = (i: number) => row.getCell(i).value;
      const title = cellText(v(4));
      const rawStart = cellText(v(1));
      if (!title && !rawStart && !cellText(v(6))) return; // 빈 줄
      if (++count > MAX_ROWS) return;
      const at = `[${sheet} ${n}번째 줄]`;
      const start = cellDate(v(1));
      const end = cellText(v(2)) ? cellDate(v(2)) : start;
      const time = cellTime(v(3));
      const cls = cellText(v(5)).replace(/\s/g, "");
      const classId = !cls || cls === ALL ? null : byName.get(cls);
      if (!start) errors.push(`${at} 시작일을 2026-12-24 처럼 적어 주세요`);
      if (!end) errors.push(`${at} 종료일을 2026-12-24 처럼 적어 주세요`);
      if (start && end && end < start) errors.push(`${at} 종료일이 시작일보다 빨라요`);
      if (time === "bad") errors.push(`${at} 시각은 10:00 처럼 적어 주세요`);
      if (!title) errors.push(`${at} ${kind === "major" ? "행사명" : "제목"}을 적어 주세요`);
      else if (title.length > 60) errors.push(`${at} 제목은 60자까지 적을 수 있어요`);
      if (classId === undefined) errors.push(`${at} '${cellText(v(5))}' 반을 찾을 수 없어요(목록에서 골라 주세요)`);
      if (!start || !end || time === "bad" || !title || title.length > 60 || classId === undefined) return;
      const holiday = kind === "event" && /^(y|yes|o|예|휴원)$/i.test(cellText(v(7)));
      events.push({ title, startsOn: start, endsOn: end, time, note: cellText(v(6)).slice(0, 300) || null, classId, kind: holiday ? "holiday" : kind });
    });
  }

  const ws = wb.getWorksheet(SHEETS.meal);
  if (ws) {
    const seen = new Set<string>();
    ws.eachRow((row, n) => {
      if (n === 1) return;
      const v = (i: number) => row.getCell(i).value;
      const lunch = cellText(v(2)).slice(0, 300);
      const snack = cellText(v(3)).slice(0, 200);
      const allergy = cellText(v(4)).slice(0, 100);
      if (!lunch && !snack && !allergy) return; // 날짜만 있는 줄은 건너뜀
      if (++count > MAX_ROWS) return;
      const at = `[식단 ${n}번째 줄]`;
      const day = cellDate(v(1));
      if (!day) return void errors.push(`${at} 날짜를 2026-12-24 처럼 적어 주세요`);
      if (seen.has(day)) return void errors.push(`${at} ${day} 식단이 두 번 적혀 있어요`);
      seen.add(day);
      if (!lunch && !snack) return void errors.push(`${at} 점심이나 간식을 적어 주세요`);
      meals.push({ day, lunch: lunch || null, snack: snack || null, allergy: allergy || null });
    });
  }
  if (count > MAX_ROWS) errors.unshift(`한 번에 ${MAX_ROWS}줄까지 올릴 수 있어요`);
  if (!errors.length && !events.length && !meals.length) errors.push("적힌 내용이 없어요. 양식에 일정·행사·식단을 적어서 올려 주세요");
  return { events, meals, errors };
}

/** 권한 확인 후 한꺼번에 저장(같은 날짜·같은 반은 덮어쓰기). 하나라도 막히면 아무것도 저장하지 않는다. */
export async function importCalendar(db: Db, s: Scope, p: Parsed) {
  if (!s.staff) throw new RuleError("일정·식단은 선생님·관리자만 올릴 수 있어요");
  const errors = [...p.errors];
  for (const e of p.events) {
    if (e.classId === null && !s.isAdmin) errors.push(`${e.startsOn} '${e.title}': 기관 전체 일정은 관리자만 올릴 수 있어요(반을 골라 주세요)`);
    else if (e.classId !== null && !s.writable.includes(e.classId)) errors.push(`${e.startsOn} '${e.title}': 담당하지 않는 반이에요`);
  }
  if (errors.length) return { ok: false as const, errors: errors.slice(0, 30), more: Math.max(0, errors.length - 30) };

  await db.transaction(async (tx) => {
    // 덮어쓰기: (같은 날짜, 같은 반, 같은 종류 묶음)에 이미 있던 일정 지우기
    const groups = new Map<string, { startsOn: string; classId: number | null; major: boolean }>();
    for (const e of p.events) groups.set(`${e.startsOn}|${e.classId}|${e.kind === "major"}`, { startsOn: e.startsOn, classId: e.classId, major: e.kind === "major" });
    for (const g of groups.values()) {
      await tx
        .delete(t.events)
        .where(
          and(
            eq(t.events.orgId, s.orgId),
            eq(t.events.startsOn, g.startsOn),
            g.classId === null ? isNull(t.events.classId) : eq(t.events.classId, g.classId),
            g.major ? eq(t.events.kind, "major") : inArray(t.events.kind, ["event", "holiday"]),
          ),
        );
    }
    if (p.events.length) await tx.insert(t.events).values(p.events.map((e) => ({ ...e, orgId: s.orgId, createdBy: s.userId })));
    for (const m of p.meals) {
      await tx
        .insert(t.meals)
        .values({ orgId: s.orgId, ...m, updatedBy: s.userId })
        .onConflictDoUpdate({ target: [t.meals.orgId, t.meals.day], set: { lunch: m.lunch, snack: m.snack, allergy: m.allergy, updatedBy: s.userId, updatedAt: new Date().toISOString() } });
    }
  });
  const ev = p.events.filter((e) => e.kind !== "major").length;
  const mj = p.events.length - ev;
  return { ok: true as const, msg: `일정 ${ev}건 · 주요행사 ${mj}건 · 식단 ${p.meals.length}일을 올렸어요` };
}
