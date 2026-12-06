/** 기관·역할·초대 규칙. DB 핸들을 받아 동작하므로 PGlite로 시험할 수 있다. */
import { randomInt } from "node:crypto";
import { and, eq, inArray, isNull, gt } from "drizzle-orm";
import type { Db } from "@/db";
import * as t from "@/db/schema";
import type { OrgFeatures, OrgKind } from "@/db/schema";

export class RuleError extends Error {}

export const KIND_LABEL: Record<OrgKind, string> = {
  daycare: "어린이집",
  kindergarten: "유치원",
  school: "학교",
  academy: "학원",
};

/** 기관 종류별 기본 메뉴: 어린이집·유치원은 투약·귀가·출석 켜짐, 학교·학원은 꺼짐 */
export function defaultFeatures(kind: OrgKind): OrgFeatures {
  const on = kind === "daycare" || kind === "kindergarten";
  return { medication: on, pickup: on, attendance: on };
}

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 헷갈리는 0/O, 1/I 제외
export function newCode(len = 8) {
  let s = "";
  for (let i = 0; i < len; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return s;
}

/** 최고관리자(운영자) 이메일: 환경변수 OPERATOR_EMAILS(쉼표 구분) */
export function operatorEmails(): string[] {
  return (process.env.OPERATOR_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
}

/** 이메일이 최고관리자 목록에 있으면 최고관리자로 지정한다(문자·이메일 인증으로 지정된 계정은 그대로 둔다). */
export async function syncOperator(db: Db, userId: string, email: string | null | undefined, list = operatorEmails()) {
  const match = !!email && list.includes(email.toLowerCase());
  if (match && !(await isOperatorUser(db, userId))) await db.update(t.users).set({ isOperator: true }).where(eq(t.users.id, userId));
  return match || (await isOperatorUser(db, userId));
}

async function isOperatorUser(db: Db, userId: string) {
  const [u] = await db.select({ op: t.users.isOperator }).from(t.users).where(eq(t.users.id, userId));
  return !!u?.op;
}

export type Membership = {
  isOperator: boolean;
  admin: { orgId: number; orgName: string; isOwner: boolean; status: t.OrgStatus }[];
  teacher: { orgId: number; orgName: string; classIds: number[] }[];
  guardian: { childId: number; childName: string; orgId: number; orgName: string; classId: number }[];
  pending: { orgId: number; orgName: string; status: t.OrgStatus }[];
};

export async function getMembership(db: Db, userId: string): Promise<Membership> {
  const [u] = await db.select({ op: t.users.isOperator }).from(t.users).where(eq(t.users.id, userId));
  const admin = await db
    .select({ orgId: t.orgs.id, orgName: t.orgs.name, isOwner: t.orgAdmins.isOwner, status: t.orgs.status })
    .from(t.orgAdmins)
    .innerJoin(t.orgs, eq(t.orgs.id, t.orgAdmins.orgId))
    .where(eq(t.orgAdmins.userId, userId));
  const teacherOrgs = await db
    .select({ orgId: t.orgs.id, orgName: t.orgs.name })
    .from(t.orgTeachers)
    .innerJoin(t.orgs, eq(t.orgs.id, t.orgTeachers.orgId))
    .where(and(eq(t.orgTeachers.userId, userId), eq(t.orgTeachers.status, "active"), eq(t.orgs.status, "active")));
  const myClasses = await db
    .select({ classId: t.classTeachers.classId, orgId: t.classes.orgId })
    .from(t.classTeachers)
    .innerJoin(t.classes, eq(t.classes.id, t.classTeachers.classId))
    .where(eq(t.classTeachers.userId, userId));
  const guardian = await db
    .select({ childId: t.children.id, childName: t.children.name, orgId: t.orgs.id, orgName: t.orgs.name, classId: t.children.classId })
    .from(t.children)
    .innerJoin(t.orgs, eq(t.orgs.id, t.children.orgId))
    .where(and(eq(t.children.guardianUserId, userId), eq(t.children.active, true), eq(t.orgs.status, "active")));
  const pending = await db
    .select({ orgId: t.orgs.id, orgName: t.orgs.name, status: t.orgs.status })
    .from(t.orgs)
    .where(and(eq(t.orgs.requestedBy, userId), inArray(t.orgs.status, ["pending", "rejected"])));
  let adminList = admin.filter((a) => a.status === "active");
  if (u?.op) {
    const all = await db.select({ orgId: t.orgs.id, orgName: t.orgs.name, status: t.orgs.status }).from(t.orgs).where(eq(t.orgs.status, "active")).orderBy(t.orgs.id);
    const mine = new Set(adminList.map((a) => a.orgId));
    adminList = [...adminList, ...all.filter((o) => !mine.has(o.orgId)).map((o) => ({ ...o, isOwner: true }))];
  }
  return {
    isOperator: !!u?.op,
    admin: adminList,
    teacher: teacherOrgs.map((o) => ({ ...o, classIds: myClasses.filter((c) => c.orgId === o.orgId).map((c) => c.classId) })),
    guardian,
    pending,
  };
}

// ===== 기관 신청·승인 =====
export async function applyOrg(db: Db, userId: string, name: string, kind: OrgKind) {
  const n = name.trim();
  if (n.length < 2 || n.length > 40) throw new RuleError("기관 이름은 2~40자로 적어 주세요");
  if (!(kind in KIND_LABEL)) throw new RuleError("기관 종류를 골라 주세요");
  const [o] = await db
    .insert(t.orgs)
    .values({ name: n, kind, features: defaultFeatures(kind), requestedBy: userId })
    .returning({ id: t.orgs.id });
  return o.id;
}

export async function assertOperator(db: Db, userId: string) {
  const [u] = await db.select({ op: t.users.isOperator }).from(t.users).where(eq(t.users.id, userId));
  if (!u?.op) throw new RuleError("운영자만 할 수 있어요");
}

export async function listOrgsForOperator(db: Db) {
  return db
    .select({ id: t.orgs.id, name: t.orgs.name, kind: t.orgs.kind, status: t.orgs.status, slug: t.orgs.slug, createdAt: t.orgs.createdAt, requester: t.users.name, email: t.users.email })
    .from(t.orgs)
    .innerJoin(t.users, eq(t.users.id, t.orgs.requestedBy))
    .orderBy(t.orgs.createdAt);
}

export async function decideOrg(db: Db, operatorId: string, orgId: number, approve: boolean) {
  await assertOperator(db, operatorId);
  const [o] = await db.select().from(t.orgs).where(eq(t.orgs.id, orgId));
  if (!o) throw new RuleError("기관을 찾을 수 없어요");
  await db.transaction(async (tx) => {
    await tx
      .update(t.orgs)
      .set({ status: approve ? "active" : "rejected", decidedAt: new Date().toISOString() })
      .where(eq(t.orgs.id, orgId));
    if (approve) {
      await tx
        .insert(t.orgAdmins)
        .values({ orgId, userId: o.requestedBy, isOwner: true, title: "원장" })
        .onConflictDoNothing();
    }
  });
}

// ===== 권한 확인 =====
export async function assertAdmin(db: Db, userId: string, orgId: number) {
  const [r] = await db
    .select({ owner: t.orgAdmins.isOwner })
    .from(t.orgAdmins)
    .innerJoin(t.orgs, eq(t.orgs.id, t.orgAdmins.orgId))
    .where(and(eq(t.orgAdmins.orgId, orgId), eq(t.orgAdmins.userId, userId), eq(t.orgs.status, "active")));
  if (!r) {
    if (await isOperatorUser(db, userId)) {
      const [o] = await db.select({ id: t.orgs.id }).from(t.orgs).where(and(eq(t.orgs.id, orgId), eq(t.orgs.status, "active")));
      if (o) return { isOwner: true };
    }
    throw new RuleError("이 기관의 관리자만 할 수 있어요");
  }
  return { isOwner: r.owner };
}

/** 쓰기 권한: 관리자는 기관 전체, 선생님은 담당 반만 */
export async function canWriteClass(db: Db, userId: string, classId: number) {
  const [c] = await db.select({ orgId: t.classes.orgId }).from(t.classes).where(eq(t.classes.id, classId));
  if (!c) return false;
  const adm = await db.select().from(t.orgAdmins).where(and(eq(t.orgAdmins.orgId, c.orgId), eq(t.orgAdmins.userId, userId)));
  if (adm.length || (await isOperatorUser(db, userId))) return true;
  const ct = await db.select().from(t.classTeachers).where(and(eq(t.classTeachers.classId, classId), eq(t.classTeachers.userId, userId)));
  return ct.length > 0;
}

/** 읽기 권한: 관리자·선생님은 기관 전체 */
export async function isStaff(db: Db, userId: string, orgId: number) {
  const a = await db.select().from(t.orgAdmins).where(and(eq(t.orgAdmins.orgId, orgId), eq(t.orgAdmins.userId, userId)));
  if (a.length || (await isOperatorUser(db, userId))) return true;
  const b = await db.select().from(t.orgTeachers).where(and(eq(t.orgTeachers.orgId, orgId), eq(t.orgTeachers.userId, userId), eq(t.orgTeachers.status, "active")));
  return b.length > 0;
}

// ===== 반·명단·선생님 =====
export async function createClass(db: Db, by: string, orgId: number, name: string) {
  await assertAdmin(db, by, orgId);
  const n = name.trim();
  if (!n || n.length > 20) throw new RuleError("반 이름은 1~20자로 적어 주세요");
  const dup = await db.select().from(t.classes).where(and(eq(t.classes.orgId, orgId), eq(t.classes.name, n)));
  if (dup.length) throw new RuleError("같은 이름의 반이 이미 있어요");
  const [c] = await db.insert(t.classes).values({ orgId, name: n }).returning({ id: t.classes.id });
  return c.id;
}

async function classInOrg(db: Db, classId: number, orgId: number) {
  const [c] = await db.select().from(t.classes).where(and(eq(t.classes.id, classId), eq(t.classes.orgId, orgId)));
  if (!c) throw new RuleError("반을 찾을 수 없어요");
  return c;
}

export async function setTeacherClass(db: Db, by: string, orgId: number, teacherId: string, classId: number, on: boolean) {
  await assertAdmin(db, by, orgId);
  await classInOrg(db, classId, orgId);
  const [m] = await db.select().from(t.orgTeachers).where(and(eq(t.orgTeachers.orgId, orgId), eq(t.orgTeachers.userId, teacherId)));
  if (!m) throw new RuleError("이 기관의 선생님이 아니에요");
  if (on && m.status !== "active") throw new RuleError("퇴사한 선생님에게는 반을 배정할 수 없어요");
  if (on) await db.insert(t.classTeachers).values({ classId, userId: teacherId }).onConflictDoNothing();
  else await db.delete(t.classTeachers).where(and(eq(t.classTeachers.classId, classId), eq(t.classTeachers.userId, teacherId)));
}

export async function addChild(db: Db, by: string, orgId: number, classId: number, name: string, guardianTitle = "보호자", photoOk = false) {
  await assertAdmin(db, by, orgId);
  await classInOrg(db, classId, orgId);
  const n = name.trim();
  if (!n || n.length > 20) throw new RuleError("이름은 1~20자로 적어 주세요");
  return db.transaction(async (tx) => {
    const [c] = await tx
      .insert(t.children)
      .values({ orgId, classId, name: n, guardianTitle: guardianTitle.trim() || "보호자", photoOk })
      .returning({ id: t.children.id });
    await tx.insert(t.consentLogs).values({ childId: c.id, photoOk, changedBy: by, source: "admin", note: "명단 등록" });
    return c.id;
  });
}

/** 사진 동의 변경: 보호자 본인 또는 관리자(서면 동의서 근거). 모두 기록을 남긴다. */
export async function setConsent(db: Db, by: string, childId: number, photoOk: boolean, note?: string) {
  const [c] = await db.select().from(t.children).where(eq(t.children.id, childId));
  if (!c) throw new RuleError("아이를 찾을 수 없어요");
  let source: "guardian" | "admin";
  if (c.guardianUserId === by) source = "guardian";
  else {
    await assertAdmin(db, by, c.orgId);
    source = "admin";
  }
  await db.transaction(async (tx) => {
    await tx.update(t.children).set({ photoOk }).where(eq(t.children.id, childId));
    await tx.insert(t.consentLogs).values({ childId, photoOk, changedBy: by, source, note: note?.trim() || null });
  });
  return source;
}

// ===== 초대 코드 =====
const DAY = 86_400_000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/** 오늘(한국 시간) YYYY-MM-DD */
export const todayKst = (now = Date.now()) => new Date(now + 9 * 3_600_000).toISOString().slice(0, 10);
function cleanDate(v: string | undefined, label: string) {
  const d = (v ?? "").trim() || todayKst();
  if (!DATE_RE.test(d) || Number.isNaN(Date.parse(d))) throw new RuleError(`${label}을 YYYY-MM-DD 형식으로 적어 주세요`);
  return d;
}

export async function createInvite(db: Db, by: string, orgId: number, kind: "teacher" | "guardian", childId?: number) {
  await assertAdmin(db, by, orgId);
  if (kind === "guardian") {
    if (!childId) throw new RuleError("아이를 골라 주세요");
    const [c] = await db.select().from(t.children).where(and(eq(t.children.id, childId), eq(t.children.orgId, orgId)));
    if (!c) throw new RuleError("아이를 찾을 수 없어요");
    if (c.guardianUserId) throw new RuleError("이미 보호자가 연결된 아이예요");
  }
  const code = newCode();
  await db.insert(t.invites).values({
    code,
    kind,
    orgId,
    childId: kind === "guardian" ? childId : null,
    createdBy: by,
    expiresAt: new Date(Date.now() + 14 * DAY).toISOString(),
  });
  return code;
}

export async function redeemInvite(db: Db, userId: string, rawCode: string, displayName: string) {
  const code = rawCode.replace(/[\s-]/g, "").toUpperCase();
  const [inv] = await db
    .select()
    .from(t.invites)
    .where(and(eq(t.invites.code, code), isNull(t.invites.usedBy), gt(t.invites.expiresAt, new Date().toISOString())));
  if (!inv) throw new RuleError("코드가 맞지 않거나 이미 쓰였어요. 기관에 새 코드를 요청해 주세요");
  const [org] = await db.select().from(t.orgs).where(eq(t.orgs.id, inv.orgId));
  if (!org || org.status !== "active") throw new RuleError("아직 이용할 수 없는 기관이에요");
  return db.transaction(async (tx) => {
    if (inv.kind === "owner") {
      await tx.insert(t.orgAdmins).values({ orgId: inv.orgId, userId, isOwner: true, title: "원장" }).onConflictDoNothing();
    } else if (inv.kind === "teacher") {
      const name = displayName.trim() || inv.displayName || "";
      if (!name || name.length > 20) throw new RuleError("선생님 이름을 1~20자로 적어 주세요");
      await tx
        .insert(t.orgTeachers)
        .values({ orgId: inv.orgId, userId, displayName: name, joinedOn: inv.joinedOn ?? todayKst() })
        .onConflictDoUpdate({ target: [t.orgTeachers.orgId, t.orgTeachers.userId], set: { status: "active", leftOn: null, displayName: name } });
    } else {
      const upd = await tx
        .update(t.children)
        .set({ guardianUserId: userId })
        .where(and(eq(t.children.id, inv.childId!), isNull(t.children.guardianUserId)))
        .returning({ id: t.children.id });
      if (!upd.length) throw new RuleError("이미 보호자가 연결된 아이예요");
    }
    await tx.update(t.invites).set({ usedBy: userId, usedAt: new Date().toISOString() }).where(eq(t.invites.code, code));
    return { kind: inv.kind, orgId: inv.orgId, orgName: org.name };
  });
}

// ===== 공동 관리자·소유권 =====
export async function addCoAdmin(db: Db, by: string, orgId: number, teacherId: string, title: string) {
  const me = await assertAdmin(db, by, orgId);
  if (!me.isOwner) throw new RuleError("대표 관리자만 관리자를 추가할 수 있어요");
  const [m] = await db.select().from(t.orgTeachers).where(and(eq(t.orgTeachers.orgId, orgId), eq(t.orgTeachers.userId, teacherId)));
  if (!m || m.status !== "active") throw new RuleError("재직 중인 선생님 중에서 고를 수 있어요");
  await db.insert(t.orgAdmins).values({ orgId, userId: teacherId, title: title.trim() || "관리자" }).onConflictDoNothing();
}

export async function transferOwner(db: Db, by: string, orgId: number, toUserId: string) {
  const me = await assertAdmin(db, by, orgId);
  if (!me.isOwner) throw new RuleError("대표 관리자만 넘길 수 있어요");
  const [a] = await db.select().from(t.orgAdmins).where(and(eq(t.orgAdmins.orgId, orgId), eq(t.orgAdmins.userId, toUserId)));
  if (!a) throw new RuleError("관리자 중에서 골라 주세요");
  await db.transaction(async (tx) => {
    await tx.update(t.orgAdmins).set({ isOwner: false }).where(and(eq(t.orgAdmins.orgId, orgId), eq(t.orgAdmins.userId, by)));
    await tx.update(t.orgAdmins).set({ isOwner: true }).where(and(eq(t.orgAdmins.orgId, orgId), eq(t.orgAdmins.userId, toUserId)));
  });
}

export async function setFeatures(db: Db, by: string, orgId: number, features: OrgFeatures) {
  await assertAdmin(db, by, orgId);
  await db.update(t.orgs).set({ features }).where(eq(t.orgs.id, orgId));
}

/** 관리자 화면용 한눈 보기 */
export async function adminOverview(db: Db, by: string, orgId: number) {
  const me = await assertAdmin(db, by, orgId);
  const [org] = await db.select().from(t.orgs).where(eq(t.orgs.id, orgId));
  const classes = await db.select({ id: t.classes.id, name: t.classes.name }).from(t.classes).where(eq(t.classes.orgId, orgId)).orderBy(t.classes.id);
  const teachers = await db
    .select({ userId: t.orgTeachers.userId, name: t.orgTeachers.displayName, status: t.orgTeachers.status, joinedOn: t.orgTeachers.joinedOn, leftOn: t.orgTeachers.leftOn, photoKey: t.users.photoKey })
    .from(t.orgTeachers)
    .innerJoin(t.users, eq(t.users.id, t.orgTeachers.userId))
    .where(eq(t.orgTeachers.orgId, orgId))
    .orderBy(t.orgTeachers.createdAt);
  const ct = classes.length
    ? await db.select().from(t.classTeachers).where(inArray(t.classTeachers.classId, classes.map((c) => c.id)))
    : [];
  const kids = await db
    .select({ id: t.children.id, name: t.children.name, classId: t.children.classId, guardianTitle: t.children.guardianTitle, photoOk: t.children.photoOk, linked: t.children.guardianUserId })
    .from(t.children)
    .where(and(eq(t.children.orgId, orgId), eq(t.children.active, true)))
    .orderBy(t.children.classId, t.children.name);
  const openInvites = await db
    .select({ code: t.invites.code, kind: t.invites.kind, childId: t.invites.childId, expiresAt: t.invites.expiresAt, email: t.invites.email, displayName: t.invites.displayName, joinedOn: t.invites.joinedOn })
    .from(t.invites)
    .where(and(eq(t.invites.orgId, orgId), isNull(t.invites.usedBy), gt(t.invites.expiresAt, new Date().toISOString())))
    .orderBy(t.invites.createdAt);
  const admins = await db
    .select({ userId: t.orgAdmins.userId, isOwner: t.orgAdmins.isOwner, title: t.orgAdmins.title, name: t.users.name })
    .from(t.orgAdmins)
    .innerJoin(t.users, eq(t.users.id, t.orgAdmins.userId))
    .where(eq(t.orgAdmins.orgId, orgId));
  return {
    me,
    org,
    classes,
    teachers: teachers.map((x) => ({ ...x, classIds: ct.filter((c) => c.userId === x.userId).map((c) => c.classId) })),
    kids: kids.map((k) => ({ ...k, linked: !!k.linked })),
    openInvites,
    admins,
  };
}

/** 명단 여러 줄 넣기: 한 줄에 "이름, 호칭, 동의(O/X)" — 호칭·동의는 생략 가능 */
export async function addChildrenBulk(db: Db, by: string, orgId: number, classId: number, text: string) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) throw new RuleError("명단을 한 줄에 한 명씩 적어 주세요");
  if (lines.length > 60) throw new RuleError("한 번에 60명까지 넣을 수 있어요");
  let n = 0;
  for (const line of lines) {
    const [name, title, ok] = line.split(/[,\t]/).map((x) => x?.trim() ?? "");
    await addChild(db, by, orgId, classId, name, title || "보호자", /^(o|y|예|동의|1|true)$/i.test(ok));
    n++;
  }
  return n;
}


// ===== 최고관리자·관리자의 직접 등록 =====
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function cleanEmail(e: string) {
  const v = e.trim().toLowerCase();
  if (!EMAIL_RE.test(v)) throw new RuleError("이메일 형식이 맞지 않아요");
  return v;
}

/** 최고관리자가 기관을 바로 등록(승인 절차 없이 이용 중). 대표 관리자 이메일을 넣으면 그 사람이 로그인할 때 대표가 된다. */
export async function createOrgDirect(db: Db, operatorId: string, name: string, kind: OrgKind, ownerEmail?: string) {
  await assertOperator(db, operatorId);
  const n = name.trim();
  if (n.length < 2 || n.length > 40) throw new RuleError("기관 이름은 2~40자로 적어 주세요");
  if (!(kind in KIND_LABEL)) throw new RuleError("기관 종류를 골라 주세요");
  const email = ownerEmail?.trim() ? cleanEmail(ownerEmail) : null;
  return db.transaction(async (tx) => {
    const [o] = await tx
      .insert(t.orgs)
      .values({ name: n, kind, status: "active", features: defaultFeatures(kind), requestedBy: operatorId, decidedAt: new Date().toISOString() })
      .returning({ id: t.orgs.id });
    if (email) {
      await tx.insert(t.invites).values({ code: newCode(), kind: "owner", orgId: o.id, createdBy: operatorId, email, expiresAt: new Date(Date.now() + 90 * DAY).toISOString() });
    }
    return o.id;
  });
}

/** 선생님 직접 등록: 이메일 + 이름. 그 이메일로 로그인하면 자동으로 선생님이 되고, 반도 미리 배정할 수 있다. */
export async function registerTeacherByEmail(db: Db, by: string, orgId: number, email: string, displayName: string, joinedOn?: string) {
  await assertAdmin(db, by, orgId);
  const e = cleanEmail(email);
  const joined = cleanDate(joinedOn, "입사일");
  const name = displayName.trim();
  if (!name || name.length > 20) throw new RuleError("선생님 이름을 1~20자로 적어 주세요");
  const [u] = await db.select({ id: t.users.id }).from(t.users).where(eq(t.users.email, e));
  if (u) {
    await db
      .insert(t.orgTeachers)
      .values({ orgId, userId: u.id, displayName: name, joinedOn: joined })
      .onConflictDoUpdate({ target: [t.orgTeachers.orgId, t.orgTeachers.userId], set: { status: "active", leftOn: null, displayName: name, joinedOn: joined } });
    return "joined" as const;
  }
  await db.insert(t.invites).values({ code: newCode(), kind: "teacher", orgId, createdBy: by, email: e, displayName: name, joinedOn: joined, expiresAt: new Date(Date.now() + 90 * DAY).toISOString() });
  return "pending" as const;
}

/** 보호자 직접 등록: 아이에 보호자 이메일을 연결. 그 이메일로 로그인하면 자동 연결. */
export async function registerGuardianByEmail(db: Db, by: string, orgId: number, childId: number, email: string) {
  await assertAdmin(db, by, orgId);
  const e = cleanEmail(email);
  const [c] = await db.select().from(t.children).where(and(eq(t.children.id, childId), eq(t.children.orgId, orgId)));
  if (!c) throw new RuleError("아이를 찾을 수 없어요");
  if (c.guardianUserId) throw new RuleError("이미 보호자가 연결된 아이예요");
  const [u] = await db.select({ id: t.users.id }).from(t.users).where(eq(t.users.email, e));
  if (u) {
    await db.update(t.children).set({ guardianUserId: u.id }).where(eq(t.children.id, childId));
    return "joined" as const;
  }
  await db.insert(t.invites).values({ code: newCode(), kind: "guardian", orgId, childId, createdBy: by, email: e, expiresAt: new Date(Date.now() + 90 * DAY).toISOString() });
  return "pending" as const;
}

/** 로그인한 사용자의 이메일로 미리 등록된 자리를 모두 연결한다. */
export async function claimEmailInvites(db: Db, userId: string, email: string | null | undefined) {
  if (!email) return 0;
  const e = email.toLowerCase();
  const now = new Date().toISOString();
  const list = await db.select().from(t.invites).where(and(eq(t.invites.email, e), isNull(t.invites.usedBy), gt(t.invites.expiresAt, now)));
  let n = 0;
  for (const inv of list) {
    await db.transaction(async (tx) => {
      const kind = inv.kind;
      if (kind === "teacher") {
        await tx
          .insert(t.orgTeachers)
          .values({ orgId: inv.orgId, userId, displayName: inv.displayName ?? "선생님", joinedOn: inv.joinedOn ?? todayKst() })
          .onConflictDoUpdate({ target: [t.orgTeachers.orgId, t.orgTeachers.userId], set: { status: "active", leftOn: null, joinedOn: inv.joinedOn ?? todayKst() } });
      } else if (kind === "owner") {
        await tx.insert(t.orgAdmins).values({ orgId: inv.orgId, userId, isOwner: true, title: "원장" }).onConflictDoNothing();
      } else if (inv.childId) {
        await tx.update(t.children).set({ guardianUserId: userId }).where(and(eq(t.children.id, inv.childId), isNull(t.children.guardianUserId)));
      }
      await tx.update(t.invites).set({ usedBy: userId, usedAt: now }).where(eq(t.invites.code, inv.code));
    });
    n++;
  }
  return n;
}


// ===== 선생님 입사·퇴사 =====
/** 퇴사 처리: 담당 반·관리자 권한을 모두 거두고 기관 화면 접근을 막는다. 쓴 알림장은 그대로 남는다. */
export async function resignTeacher(db: Db, by: string, orgId: number, teacherId: string, leftOn?: string) {
  await assertAdmin(db, by, orgId);
  const day = cleanDate(leftOn, "퇴사일");
  const [m] = await db.select().from(t.orgTeachers).where(and(eq(t.orgTeachers.orgId, orgId), eq(t.orgTeachers.userId, teacherId)));
  if (!m) throw new RuleError("이 기관의 선생님이 아니에요");
  if (m.status === "left") throw new RuleError("이미 퇴사 처리된 선생님이에요");
  if (m.joinedOn && day < m.joinedOn) throw new RuleError("퇴사일이 입사일보다 빨라요");
  const [adm] = await db.select().from(t.orgAdmins).where(and(eq(t.orgAdmins.orgId, orgId), eq(t.orgAdmins.userId, teacherId)));
  if (adm?.isOwner) throw new RuleError("대표 관리자는 대표를 다른 분께 넘긴 뒤 퇴사 처리할 수 있어요");
  const cls = await db.select({ id: t.classes.id }).from(t.classes).where(eq(t.classes.orgId, orgId));
  await db.transaction(async (tx) => {
    await tx.update(t.orgTeachers).set({ status: "left", leftOn: day }).where(and(eq(t.orgTeachers.orgId, orgId), eq(t.orgTeachers.userId, teacherId)));
    if (cls.length) await tx.delete(t.classTeachers).where(and(eq(t.classTeachers.userId, teacherId), inArray(t.classTeachers.classId, cls.map((c) => c.id))));
    if (adm) await tx.delete(t.orgAdmins).where(and(eq(t.orgAdmins.orgId, orgId), eq(t.orgAdmins.userId, teacherId)));
  });
}

/** 재입사: 다시 재직 상태로(반은 새로 배정) */
export async function rehireTeacher(db: Db, by: string, orgId: number, teacherId: string, joinedOn?: string) {
  await assertAdmin(db, by, orgId);
  const day = cleanDate(joinedOn, "입사일");
  const [m] = await db.select().from(t.orgTeachers).where(and(eq(t.orgTeachers.orgId, orgId), eq(t.orgTeachers.userId, teacherId)));
  if (!m) throw new RuleError("이 기관의 선생님이 아니에요");
  if (m.status === "active") throw new RuleError("이미 재직 중인 선생님이에요");
  await db.update(t.orgTeachers).set({ status: "active", joinedOn: day, leftOn: null }).where(and(eq(t.orgTeachers.orgId, orgId), eq(t.orgTeachers.userId, teacherId)));
}

/** 입사일 고치기 */
export async function setJoinedOn(db: Db, by: string, orgId: number, teacherId: string, joinedOn: string) {
  await assertAdmin(db, by, orgId);
  const day = cleanDate(joinedOn, "입사일");
  await db.update(t.orgTeachers).set({ joinedOn: day }).where(and(eq(t.orgTeachers.orgId, orgId), eq(t.orgTeachers.userId, teacherId)));
}

/** 기관 이름 바꾸기: 최고관리자 또는 그 기관 관리자 */
export async function renameOrg(db: Db, by: string, orgId: number, name: string) {
  await assertAdmin(db, by, orgId);
  const n = name.trim();
  if (n.length < 2 || n.length > 40) throw new RuleError("기관 이름은 2~40자로 적어 주세요");
  await db.update(t.orgs).set({ name: n }).where(eq(t.orgs.id, orgId));
  return n;
}
