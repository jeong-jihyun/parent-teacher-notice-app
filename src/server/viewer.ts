/** 로그인한 사용자와 지금 보고 있는 역할(관리자·선생님·보호자)을 정한다. */
import { asTeacher } from "@/lib/format";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { auth } from "@/auth";
import { getDb, type Db } from "@/db";
import * as t from "@/db/schema";
import { claimEmailInvites, getMembership, operatorEmails, syncOperator, type Membership } from "./orgs";
import { DrizzleRepo } from "./drizzle-repo";
import { BlobPhotoStore } from "./blob-store";

export type Ctx = { kind: "admin" | "teacher" | "guardian"; id: number; label: string };

export type Viewer = {
  userId: string;
  userName: string;
  isOperator: boolean;
  ctx: Ctx;
  contexts: Ctx[];
  orgId: number;
  orgName: string;
  /** 읽기 가능한 반(관리자·선생님: 기관 전체, 보호자: 아이 반) */
  classes: { id: number; name: string }[];
  /** 쓰기 가능한 반(관리자: 전체, 선생님: 담당 반, 보호자: 없음) */
  writable: number[];
  child: { id: number; name: string; guardianTitle: string; photoOk: boolean; classId: number } | null;
  teacherName: string | null;
  /** 내 프로필 사진 열쇠 */
  photoKey: string | null;
  db: Db;
};

export const CTX_COOKIE = "ctx";

export function contextsOf(m: Membership): Ctx[] {
  return [
    ...m.admin.map((a) => ({ kind: "admin" as const, id: a.orgId, label: `${a.orgName} 관리자` })),
    ...m.teacher.map((x) => ({ kind: "teacher" as const, id: x.orgId, label: `${x.orgName} 선생님` })),
    ...m.guardian.map((g) => ({ kind: "guardian" as const, id: g.childId, label: `${g.childName} 보호자` })),
  ];
}

/** 로그인 정보만(역할 없이) */
export const getUser = cache(async () => {
  await connection();
  const s = await auth();
  if (!s?.user?.id) return null;
  const db = getDb();
  // 로그인 이후에 등록된 자리·권한도 바로 반영한다.
  if (operatorEmails().length) await syncOperator(db, s.user.id, s.user.email);
  await claimEmailInvites(db, s.user.id, s.user.email);
  return { id: s.user.id, name: s.user.name ?? "사용자", email: s.user.email ?? null };
});

export const getViewer = cache(async (): Promise<Viewer | null> => {
  const user = await getUser();
  if (!user) return null;
  const db = getDb();
  const m = await getMembership(db, user.id);
  const contexts = contextsOf(m);
  if (!contexts.length) return null;
  const [me] = await db.select({ photoKey: t.users.photoKey }).from(t.users).where(eq(t.users.id, user.id));
  const photoKey = me?.photoKey ?? null;
  const want = (await cookies()).get(CTX_COOKIE)?.value;
  const ctx = contexts.find((c) => `${c.kind}:${c.id}` === want) ?? contexts[0];

  if (ctx.kind === "guardian") {
    const [c] = await db.select().from(t.children).where(eq(t.children.id, ctx.id));
    const [o] = await db.select().from(t.orgs).where(eq(t.orgs.id, c.orgId));
    const [cl] = await db.select().from(t.classes).where(eq(t.classes.id, c.classId));
    return {
      userId: user.id, userName: user.name, isOperator: m.isOperator, ctx, contexts,
      orgId: o.id, orgName: o.name,
      classes: [{ id: cl.id, name: cl.name }], writable: [],
      child: { id: c.id, name: c.name, guardianTitle: c.guardianTitle, photoOk: c.photoOk, classId: c.classId },
      teacherName: null, photoKey, db,
    };
  }
  const orgId = ctx.id;
  const [o] = await db.select().from(t.orgs).where(eq(t.orgs.id, orgId));
  const classes = (await db.select({ id: t.classes.id, name: t.classes.name }).from(t.classes).where(eq(t.classes.orgId, orgId)).orderBy(asc(t.classes.id)));
  const writable =
    ctx.kind === "admin" ? classes.map((c) => c.id) : (m.teacher.find((x) => x.orgId === orgId)?.classIds ?? []);
  const [tn] = await db
    .select({ n: t.orgTeachers.displayName })
    .from(t.orgTeachers)
    .where(and(eq(t.orgTeachers.orgId, orgId), eq(t.orgTeachers.userId, user.id)));
  return {
    userId: user.id, userName: user.name, isOperator: m.isOperator, ctx, contexts,
    orgId, orgName: o.name, classes, writable, child: null,
    teacherName: tn?.n ?? (ctx.kind === "admin" ? "관리자" : user.name), photoKey, db,
  };
});

/** 앱 화면용: 로그인·역할이 없으면 알맞은 화면으로 보낸다. */
export async function requireViewer(): Promise<Viewer> {
  const v = await getViewer();
  if (v) return v;
  if (!(await getUser())) redirect("/login");
  redirect("/start");
}

export function repoFor(v: Pick<Viewer, "db" | "orgId" | "userId">) {
  return new DrizzleRepo(v.db, v.orgId, v.userId);
}

export const photoStore = () => new BlobPhotoStore();

/** 일정·식단 등 기관 기능의 권한 범위 */
export function scopeOf(v: Viewer) {
  return { orgId: v.orgId, isAdmin: v.ctx.kind === "admin", writable: v.writable, classes: v.classes.map((c) => c.id), userId: v.userId, staff: v.ctx.kind !== "guardian" };
}

/** 1:1 대화용 신분 */
export function dmScopeOf(v: Viewer) {
  const role = v.ctx.kind === "guardian" ? ("guardian" as const) : v.ctx.kind === "admin" ? ("admin" as const) : ("teacher" as const);
  const name = role === "guardian" ? `${v.child!.name} ${v.child!.guardianTitle}` : role === "admin" ? `${v.orgName} 관리자` : `${asTeacher(v.teacherName)}`;
  return { orgId: v.orgId, userId: v.userId, role, writable: v.writable, childId: v.child?.id ?? null, name };
}

/** 앨범·동영상 권한 범위 */
export function mediaScopeOf(v: Viewer) {
  const role = v.ctx.kind === "guardian" ? ("guardian" as const) : v.ctx.kind === "admin" ? ("admin" as const) : ("teacher" as const);
  return { orgId: v.orgId, userId: v.userId, role, writable: v.writable, classes: v.classes.map((c) => c.id) };
}

/** 투약·귀가·출석 권한 범위 */
export function careScopeOf(v: Viewer) {
  const role = v.ctx.kind === "guardian" ? ("guardian" as const) : v.ctx.kind === "admin" ? ("admin" as const) : ("teacher" as const);
  return { orgId: v.orgId, userId: v.userId, role, writable: v.writable, childId: v.child?.id ?? null, staffName: role === "admin" ? `${v.orgName} 관리자` : `${asTeacher(v.teacherName)}` };
}
