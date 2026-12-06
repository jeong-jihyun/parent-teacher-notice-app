/**
 * 6단계: 투약의뢰서·귀가동의서(보호자 작성+서명 → 선생님 확인), 출석부(선생님 체크 + 보호자 결석 알림).
 * 보호자는 자기 아이만, 선생님은 담당 반만, 관리자는 기관 전체. 기관이 메뉴를 끄면 쓸 수 없다.
 */
import { and, asc, desc, eq, gte, inArray, lte } from "drizzle-orm";
import type { Db } from "@/db";
import * as t from "@/db/schema";
import type { PhotoStore } from "@/engine";
import { cleanSignature } from "./letters";
import { RuleError, todayKst } from "./orgs";

export type CareScope = { orgId: number; userId: string; role: "admin" | "teacher" | "guardian"; writable: number[]; childId: number | null; staffName: string };
type Kind = "medication" | "pickup";
const LABEL = { medication: "투약의뢰서", pickup: "귀가동의서", attendance: "출석부" } as const;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const txt = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

async function feature(db: Db, orgId: number, f: Kind | "attendance") {
  const [o] = await db.select({ features: t.orgs.features }).from(t.orgs).where(eq(t.orgs.id, orgId));
  if (!o?.features?.[f]) throw new RuleError(`기관에서 ${LABEL[f]} 메뉴를 쓰지 않아요(기관 관리 → 메뉴 켜기에서 켤 수 있어요)`);
}

async function myChild(db: Db, s: CareScope, childId: number) {
  if (s.role !== "guardian" || s.childId !== childId) throw new RuleError("우리 아이 서류만 쓸 수 있어요");
  const [c] = await db.select().from(t.children).where(eq(t.children.id, childId));
  if (!c || c.guardianUserId !== s.userId || c.orgId !== s.orgId) throw new RuleError("우리 아이 서류만 쓸 수 있어요");
  return c;
}

function staffClass(s: CareScope, classId: number) {
  if (s.role === "guardian" || !s.writable.includes(classId)) throw new RuleError("담당 반만 볼 수 있어요");
}

// ===== 투약의뢰서·귀가동의서 =====
export function checkCareData(kind: Kind, raw: Record<string, unknown>): t.MedicationData | t.PickupData {
  if (kind === "medication") {
    const d: t.MedicationData = { medicine: txt(raw.medicine, 40), symptom: txt(raw.symptom, 60), dose: txt(raw.dose, 40), times: txt(raw.times, 40), storage: raw.storage === "냉장" ? "냉장" : "실온", note: txt(raw.note, 200) };
    const miss = [!d.medicine && "약 이름", !d.symptom && "증상", !d.dose && "용량", !d.times && "먹일 시간"].filter(Boolean);
    if (miss.length) throw new RuleError(`${miss.join(", ")}을(를) 적어 주세요`);
    return d;
  }
  const method = raw.method === "차량" || raw.method === "기타" ? raw.method : "보호자";
  const phone = txt(raw.phone, 20);
  const d: t.PickupData = { method, pickupName: txt(raw.pickupName, 20), relation: txt(raw.relation, 20), phone, time: txt(raw.time, 10), note: txt(raw.note, 200) };
  const miss = [!d.pickupName && "데려갈 분 이름", !d.relation && "아이와의 관계", !d.phone && "연락처"].filter(Boolean);
  if (miss.length) throw new RuleError(`${miss.join(", ")}을(를) 적어 주세요`);
  if (!/^0\d{1,2}-?\d{3,4}-?\d{4}$/.test(phone)) throw new RuleError("연락처는 010-1234-5678처럼 적어 주세요");
  if (d.time && !/^\d{2}:\d{2}$/.test(d.time)) throw new RuleError("귀가 시간은 16:30처럼 적어 주세요");
  return d;
}

export async function submitCare(db: Db, store: PhotoStore, s: CareScope, kind: Kind, input: { childId: number; day: string; data: Record<string, unknown>; signature: string; signedName: string }, today = todayKst()) {
  await feature(db, s.orgId, kind);
  const c = await myChild(db, s, input.childId);
  if (!DATE_RE.test(input.day) || input.day < today || input.day > addDays(today, 30)) throw new RuleError("날짜는 오늘부터 30일 안으로 골라 주세요");
  const data = checkCareData(kind, input.data);
  const name = input.signedName.trim();
  if (!name || name.length > 20) throw new RuleError("서명한 분 이름을 적어 주세요");
  const png = await cleanSignature(input.signature);
  const key = await store.put(`${kind}-${c.id}-${input.day}`, "png", png);
  const [r] = await db
    .insert(t.careForms)
    .values({ orgId: s.orgId, classId: c.classId, childId: c.id, kind, day: input.day, data, signatureKey: key, signedName: name, submittedBy: s.userId, submittedAt: new Date().toISOString() })
    .returning({ id: t.careForms.id });
  return r.id;
}

export async function myCareForms(db: Db, s: CareScope, kind: Kind) {
  if (s.role !== "guardian" || !s.childId) return [];
  return db.select().from(t.careForms).where(and(eq(t.careForms.childId, s.childId), eq(t.careForms.kind, kind))).orderBy(desc(t.careForms.day), desc(t.careForms.id)).limit(30);
}

/** 선생님·관리자: 그날 반 서류 */
export async function careForDay(db: Db, s: CareScope, kind: Kind, day: string) {
  if (s.role === "guardian") throw new RuleError("선생님·관리자만 볼 수 있어요");
  if (!s.writable.length) return [];
  return db
    .select({ f: t.careForms, child: t.children.name, classId: t.children.classId })
    .from(t.careForms)
    .innerJoin(t.children, eq(t.children.id, t.careForms.childId))
    .where(and(eq(t.careForms.orgId, s.orgId), eq(t.careForms.kind, kind), eq(t.careForms.day, day), inArray(t.careForms.classId, s.writable)))
    .orderBy(asc(t.children.name));
}

export async function markCareDone(db: Db, s: CareScope, id: number, note: string) {
  const [f] = await db.select().from(t.careForms).where(and(eq(t.careForms.id, id), eq(t.careForms.orgId, s.orgId)));
  if (!f) throw new RuleError("서류를 찾을 수 없어요");
  staffClass(s, f.classId);
  await db.update(t.careForms).set({ doneBy: s.userId, doneName: s.staffName, doneAt: new Date().toISOString(), doneNote: txt(note, 200) || null }).where(eq(t.careForms.id, id));
}

/** 서명 그림 보기 권한: 쓴 보호자, 그 반 선생님, 관리자 */
export async function careFormFor(db: Db, s: CareScope, id: number) {
  const [f] = await db.select().from(t.careForms).where(and(eq(t.careForms.id, id), eq(t.careForms.orgId, s.orgId)));
  if (!f) return null;
  if (s.role === "guardian" ? f.childId !== s.childId : !s.writable.includes(f.classId)) return null;
  return f;
}

// ===== 출석부 =====
export const ATTEND_LABEL: Record<t.AttendStatus, string> = { present: "출석", absent: "결석", late: "지각", early: "조퇴" };
const NOTICE_LABEL = { absent: "결석", late: "지각", early: "조퇴" } as const;
export { NOTICE_LABEL };

export async function attendanceSheet(db: Db, s: CareScope, classId: number, day: string) {
  await feature(db, s.orgId, "attendance");
  staffClass(s, classId);
  if (!DATE_RE.test(day)) throw new RuleError("날짜를 골라 주세요");
  const kids = await db.select({ id: t.children.id, name: t.children.name }).from(t.children).where(and(eq(t.children.classId, classId), eq(t.children.active, true))).orderBy(asc(t.children.name));
  const ids = kids.map((k) => k.id);
  const marks = ids.length ? await db.select().from(t.attendance).where(and(inArray(t.attendance.childId, ids), eq(t.attendance.day, day))) : [];
  const notes = ids.length ? await db.select().from(t.absenceNotices).where(and(inArray(t.absenceNotices.childId, ids), eq(t.absenceNotices.day, day))) : [];
  return kids.map((k) => ({ ...k, mark: marks.find((m) => m.childId === k.id) ?? null, notice: notes.find((n) => n.childId === k.id) ?? null }));
}

export async function saveAttendance(db: Db, s: CareScope, classId: number, day: string, rows: { childId: number; status: t.AttendStatus; note?: string }[], today = todayKst()) {
  await feature(db, s.orgId, "attendance");
  staffClass(s, classId);
  if (!DATE_RE.test(day) || day > today) throw new RuleError("오늘이나 지난 날만 출석을 적을 수 있어요");
  const kids = await db.select({ id: t.children.id }).from(t.children).where(eq(t.children.classId, classId));
  const okIds = new Set(kids.map((k) => k.id));
  const now = new Date().toISOString();
  for (const r of rows) {
    if (!okIds.has(r.childId)) throw new RuleError("반에 없는 아이예요");
    if (!(r.status in ATTEND_LABEL)) throw new RuleError("출석 상태를 골라 주세요");
    const v = { status: r.status, note: txt(r.note, 100) || null, checkedBy: s.userId, checkedAt: now };
    await db
      .insert(t.attendance)
      .values({ orgId: s.orgId, classId, childId: r.childId, day, ...v })
      .onConflictDoUpdate({ target: [t.attendance.childId, t.attendance.day], set: v });
  }
}

export async function monthAttendance(db: Db, s: CareScope, classId: number, month: string) {
  await feature(db, s.orgId, "attendance");
  staffClass(s, classId);
  if (!/^\d{4}-\d{2}$/.test(month)) throw new RuleError("달을 골라 주세요");
  const kids = await db.select({ id: t.children.id, name: t.children.name }).from(t.children).where(eq(t.children.classId, classId)).orderBy(asc(t.children.name));
  const rows = await db.select().from(t.attendance).where(and(eq(t.attendance.classId, classId), gte(t.attendance.day, `${month}-01`), lte(t.attendance.day, `${month}-31`)));
  return { kids, rows };
}

export async function submitAbsence(db: Db, s: CareScope, input: { childId: number; day: string; kind: string; reason: string }, today = todayKst()) {
  await feature(db, s.orgId, "attendance");
  const c = await myChild(db, s, input.childId);
  if (!DATE_RE.test(input.day) || input.day < today || input.day > addDays(today, 30)) throw new RuleError("날짜는 오늘부터 30일 안으로 골라 주세요");
  const kind = input.kind === "late" || input.kind === "early" ? input.kind : "absent";
  const reason = txt(input.reason, 200);
  if (!reason) throw new RuleError("사유를 적어 주세요(예: 감기로 병원 진료)");
  const v = { kind, reason, submittedBy: s.userId, submittedAt: new Date().toISOString() } as const;
  await db
    .insert(t.absenceNotices)
    .values({ orgId: s.orgId, classId: c.classId, childId: c.id, day: input.day, ...v })
    .onConflictDoUpdate({ target: [t.absenceNotices.childId, t.absenceNotices.day], set: v });
}

export async function myAbsences(db: Db, s: CareScope) {
  if (s.role !== "guardian" || !s.childId) return [];
  const notes = await db.select().from(t.absenceNotices).where(eq(t.absenceNotices.childId, s.childId)).orderBy(desc(t.absenceNotices.day)).limit(20);
  const marks = await db.select().from(t.attendance).where(eq(t.attendance.childId, s.childId)).orderBy(desc(t.attendance.day)).limit(31);
  return { notes, marks };
}

export async function deleteAbsence(db: Db, s: CareScope, id: number, today = todayKst()) {
  const [n] = await db.select().from(t.absenceNotices).where(eq(t.absenceNotices.id, id));
  if (!n || n.childId !== s.childId || n.submittedBy !== s.userId) throw new RuleError("우리 아이 알림만 지울 수 있어요");
  if (n.day < today) throw new RuleError("지난 날 알림은 지울 수 없어요");
  await db.delete(t.absenceNotices).where(eq(t.absenceNotices.id, id));
}
