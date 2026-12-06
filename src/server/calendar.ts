/** 일정·식단 규칙. 관리자는 기관 전체·모든 반, 선생님은 담당 반 일정과 식단, 보호자는 보기만. */
import { and, asc, eq, gte, inArray, isNull, lte, or } from "drizzle-orm";
import type { Db } from "@/db";
import * as t from "@/db/schema";
import { RuleError } from "./orgs";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const okDate = (d: string) => DATE_RE.test(d) && !Number.isNaN(Date.parse(d));

export type Scope = { orgId: number; isAdmin: boolean; writable: number[]; classes: number[]; userId: string; staff: boolean };

export type EventInput = { title: string; startsOn: string; endsOn?: string; time?: string; note?: string; classId?: number | null; kind?: "event" | "holiday" | "major" };

function checkEvent(s: Scope, e: EventInput) {
  const title = e.title.trim();
  if (!title || title.length > 60) throw new RuleError("일정 이름은 1~60자로 적어 주세요");
  const start = e.startsOn;
  const end = e.endsOn?.trim() || start;
  if (!okDate(start) || !okDate(end)) throw new RuleError("날짜를 골라 주세요");
  if (end < start) throw new RuleError("끝나는 날이 시작하는 날보다 빨라요");
  const time = e.time?.trim() || null;
  if (time && !/^\d{2}:\d{2}$/.test(time)) throw new RuleError("시각은 10:00처럼 적어 주세요");
  const classId = e.classId ?? null;
  if (classId === null && !s.isAdmin) throw new RuleError("기관 전체 일정은 관리자만 올릴 수 있어요");
  if (classId !== null && !s.writable.includes(classId)) throw new RuleError("이 반 일정은 올릴 수 없어요");
  return { title, startsOn: start, endsOn: end, time, note: e.note?.trim().slice(0, 300) || null, classId, kind: e.kind === "holiday" || e.kind === "major" ? e.kind : ("event" as const) };
}

export async function addEvent(db: Db, s: Scope, e: EventInput) {
  const v = checkEvent(s, e);
  const [r] = await db.insert(t.events).values({ ...v, orgId: s.orgId, createdBy: s.userId }).returning({ id: t.events.id });
  return r.id;
}

async function ownEvent(db: Db, s: Scope, id: number) {
  const [ev] = await db.select().from(t.events).where(and(eq(t.events.id, id), eq(t.events.orgId, s.orgId)));
  if (!ev) throw new RuleError("일정을 찾을 수 없어요");
  if (ev.classId === null ? !s.isAdmin : !s.writable.includes(ev.classId)) throw new RuleError("이 일정은 고칠 수 없어요");
  return ev;
}

export async function updateEvent(db: Db, s: Scope, id: number, e: EventInput) {
  await ownEvent(db, s, id);
  await db.update(t.events).set(checkEvent(s, e)).where(eq(t.events.id, id));
}

export async function deleteEvent(db: Db, s: Scope, id: number) {
  await ownEvent(db, s, id);
  await db.delete(t.events).where(eq(t.events.id, id));
}

/** 그 달에 보이는 일정: 기관 전체 + 볼 수 있는 반 */
export async function eventsBetween(db: Db, s: Scope, from: string, to: string) {
  const visible = s.classes.length ? or(isNull(t.events.classId), inArray(t.events.classId, s.classes)) : isNull(t.events.classId);
  return db
    .select()
    .from(t.events)
    .where(and(eq(t.events.orgId, s.orgId), lte(t.events.startsOn, to), gte(t.events.endsOn, from), visible))
    .orderBy(asc(t.events.startsOn), asc(t.events.time));
}

// ===== 식단 =====
export type MealInput = { day: string; lunch?: string; snack?: string; allergy?: string };

export async function saveMeal(db: Db, s: Scope, m: MealInput) {
  if (!s.staff) throw new RuleError("식단은 선생님·관리자만 올릴 수 있어요");
  if (!okDate(m.day)) throw new RuleError("날짜를 골라 주세요");
  const v = { lunch: m.lunch?.trim().slice(0, 300) || null, snack: m.snack?.trim().slice(0, 200) || null, allergy: m.allergy?.trim().slice(0, 100) || null };
  if (!v.lunch && !v.snack) {
    await db.delete(t.meals).where(and(eq(t.meals.orgId, s.orgId), eq(t.meals.day, m.day)));
    return;
  }
  await db
    .insert(t.meals)
    .values({ orgId: s.orgId, day: m.day, ...v, updatedBy: s.userId })
    .onConflictDoUpdate({ target: [t.meals.orgId, t.meals.day], set: { ...v, updatedBy: s.userId, updatedAt: new Date().toISOString() } });
}

/**
 * 한 달 붙여넣기: 엑셀에서 복사한 줄(탭 구분) 또는 "날짜 | 점심 | 간식 | 알레르기".
 * 날짜는 2026-12-01, 12/1, 1(그 달 1일) 모두 받는다.
 */
export function parseMealPaste(text: string, year: number, month: number): MealInput[] {
  const out: MealInput[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const cells = line.split(/\t|\s*\|\s*/).map((c) => c.trim());
    const d = cells[0];
    let day: string | null = null;
    let m: RegExpMatchArray | null;
    if ((m = d.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/))) day = `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
    else if ((m = d.match(/^(\d{1,2})[/.월]\s*(\d{1,2})일?/))) day = `${year}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
    else if ((m = d.match(/^(\d{1,2})일?(\([^)]*\))?$/))) day = `${year}-${String(month).padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    if (!day || !okDate(day)) throw new RuleError(`날짜를 알아볼 수 없는 줄이에요: ${line.slice(0, 30)}`);
    out.push({ day, lunch: cells[1] ?? "", snack: cells[2] ?? "", allergy: cells[3] ?? "" });
  }
  if (out.length > 31) throw new RuleError("한 번에 31일까지 넣을 수 있어요");
  return out;
}

export async function mealsBetween(db: Db, orgId: number, from: string, to: string) {
  return db.select().from(t.meals).where(and(eq(t.meals.orgId, orgId), gte(t.meals.day, from), lte(t.meals.day, to))).orderBy(asc(t.meals.day));
}

export async function setMealPhoto(db: Db, s: Scope, day: string, key: string | null) {
  if (!s.staff) throw new RuleError("식단은 선생님·관리자만 올릴 수 있어요");
  const [m] = await db.select().from(t.meals).where(and(eq(t.meals.orgId, s.orgId), eq(t.meals.day, day)));
  if (!m) throw new RuleError("그날 식단을 먼저 적어 주세요");
  await db.update(t.meals).set({ photoKey: key }).where(eq(t.meals.id, m.id));
  return m.photoKey;
}
