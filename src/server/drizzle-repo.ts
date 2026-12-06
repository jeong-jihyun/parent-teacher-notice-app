/**
 * 엔진 Repo의 Postgres 구현. 한 기관(orgId) 범위로만 읽고 쓴다.
 * 엔진의 '보호자' 한 줄 = DB의 아이 한 명(아이당 보호자 한 명 규칙). 전화번호는 저장하지 않는다.
 */
import { and, asc, count, desc, eq } from "drizzle-orm";
import type { Db } from "@/db";
import * as t from "@/db/schema";
import type { Repo } from "@/engine/repo";
import type { ClassRow, DeliveryRow, DeliveryStatus, GuardianRow, NoticeRow } from "@/engine/types";

type ChildRow = typeof t.children.$inferSelect;
type NoticeDb = typeof t.notices.$inferSelect;
type DeliveryDb = typeof t.deliveries.$inferSelect;

const toGuardian = (c: ChildRow): GuardianRow => ({
  id: c.id,
  classId: c.classId,
  child: c.name,
  name: c.guardianTitle,
  phone: "",
  photoOk: c.photoOk,
  active: c.active,
});

const toNotice = (n: NoticeDb): NoticeRow => ({
  id: n.id,
  classId: n.classId,
  kind: n.kind,
  title: n.title,
  body: n.body,
  bodyHtml: n.bodyHtml,
  items: n.items,
  important: n.important,
  author: n.author,
  photos: n.photos,
  created: new Date(n.createdAt).toISOString(),
  updated: n.updatedAt ? new Date(n.updatedAt).toISOString() : null,
});

const toDelivery = (d: DeliveryDb): DeliveryRow => ({
  id: d.id,
  noticeId: d.noticeId,
  guardianId: d.childId,
  token: d.token,
  status: d.status,
  readAt: d.readAt ? new Date(d.readAt).toISOString() : null,
});

export class DrizzleRepo implements Repo {
  constructor(
    private db: Db,
    private orgId: number,
    private authorUserId: string | null = null,
  ) {}

  transaction<T>(fn: (tx: Repo) => Promise<T>): Promise<T> {
    return this.db.transaction((tx) => fn(new DrizzleRepo(tx as unknown as Db, this.orgId, this.authorUserId)));
  }

  async addClass(name: string): Promise<ClassRow> {
    const found = await this.findClassByName(name);
    if (found) return found;
    const [c] = await this.db.insert(t.classes).values({ orgId: this.orgId, name }).returning();
    return { id: c.id, name: c.name };
  }

  async findClassByName(name: string) {
    const [c] = await this.db.select().from(t.classes).where(and(eq(t.classes.orgId, this.orgId), eq(t.classes.name, name)));
    return c ? { id: c.id, name: c.name } : null;
  }

  async listClasses() {
    const rows = await this.db.select().from(t.classes).where(eq(t.classes.orgId, this.orgId)).orderBy(asc(t.classes.id));
    return rows.map((c) => ({ id: c.id, name: c.name }));
  }

  async insertGuardian(g: Omit<GuardianRow, "id">) {
    const [c] = await this.db
      .insert(t.children)
      .values({ orgId: this.orgId, classId: g.classId, name: g.child, guardianTitle: g.name || "보호자", photoOk: g.photoOk, active: g.active })
      .returning();
    return toGuardian(c);
  }

  async findGuardian(classId: number, child: string) {
    const [c] = await this.db
      .select()
      .from(t.children)
      .where(and(eq(t.children.orgId, this.orgId), eq(t.children.classId, classId), eq(t.children.name, child)));
    return c ? toGuardian(c) : null;
  }

  async activeGuardians(classId: number) {
    const rows = await this.db
      .select()
      .from(t.children)
      .where(and(eq(t.children.orgId, this.orgId), eq(t.children.classId, classId), eq(t.children.active, true)))
      .orderBy(asc(t.children.id));
    return rows.map(toGuardian);
  }

  async guardianById(id: number) {
    const [c] = await this.db.select().from(t.children).where(and(eq(t.children.id, id), eq(t.children.orgId, this.orgId)));
    return c ? toGuardian(c) : null;
  }

  async insertNotice(n: Omit<NoticeRow, "id">) {
    const [row] = await this.db
      .insert(t.notices)
      .values({
        orgId: this.orgId,
        classId: n.classId,
        kind: n.kind,
        title: n.title,
        body: n.body,
        bodyHtml: n.bodyHtml ?? null,
        items: n.items,
        important: n.important,
        author: n.author,
        authorUserId: this.authorUserId,
        photos: n.photos,
        createdAt: n.created,
      })
      .returning();
    return toNotice(row);
  }

  async noticeById(id: number) {
    const [n] = await this.db.select().from(t.notices).where(and(eq(t.notices.id, id), eq(t.notices.orgId, this.orgId)));
    return n ? toNotice(n) : null;
  }

  async listNotices(classId: number) {
    const rows = await this.db
      .select()
      .from(t.notices)
      .where(and(eq(t.notices.orgId, this.orgId), eq(t.notices.classId, classId)))
      .orderBy(desc(t.notices.createdAt), desc(t.notices.id));
    return rows.map(toNotice);
  }

  async countNotices() {
    const [r] = await this.db.select({ n: count() }).from(t.notices).where(eq(t.notices.orgId, this.orgId));
    return Number(r.n);
  }

  async updateNotice(id: number, patch: Partial<Pick<NoticeRow, "title" | "body" | "bodyHtml" | "items" | "important" | "photos" | "updated">>) {
    const { updated, ...rest } = patch;
    await this.db
      .update(t.notices)
      .set({ ...rest, ...(updated !== undefined ? { updatedAt: updated } : {}) })
      .where(and(eq(t.notices.id, id), eq(t.notices.orgId, this.orgId)));
  }

  async deleteNotice(id: number) {
    // 전달 기록은 외래키(cascade)로 함께 지워진다
    await this.db.delete(t.notices).where(and(eq(t.notices.id, id), eq(t.notices.orgId, this.orgId)));
  }

  async insertDelivery(d: Omit<DeliveryRow, "id">) {
    const [row] = await this.db
      .insert(t.deliveries)
      .values({ noticeId: d.noticeId, childId: d.guardianId, token: d.token, status: d.status, readAt: d.readAt })
      .returning();
    return toDelivery(row);
  }

  async deliveryByToken(token: string) {
    const [r] = await this.db
      .select({ d: t.deliveries })
      .from(t.deliveries)
      .innerJoin(t.notices, eq(t.notices.id, t.deliveries.noticeId))
      .where(and(eq(t.deliveries.token, token), eq(t.notices.orgId, this.orgId)));
    return r ? toDelivery(r.d) : null;
  }

  async deliveriesForNotice(noticeId: number) {
    const rows = await this.db
      .select({ d: t.deliveries })
      .from(t.deliveries)
      .innerJoin(t.notices, eq(t.notices.id, t.deliveries.noticeId))
      .where(and(eq(t.deliveries.noticeId, noticeId), eq(t.notices.orgId, this.orgId)))
      .orderBy(asc(t.deliveries.id));
    return rows.map((r) => toDelivery(r.d));
  }

  async updateDelivery(id: number, patch: { status?: DeliveryStatus; readAt?: string | null }) {
    await this.db.update(t.deliveries).set(patch).where(eq(t.deliveries.id, id));
  }
}

/** 토큰만으로 기관을 찾는다(보호자 링크 열기용). */
export async function orgIdForToken(db: Db, token: string): Promise<number | null> {
  const [r] = await db
    .select({ orgId: t.notices.orgId })
    .from(t.deliveries)
    .innerJoin(t.notices, eq(t.notices.id, t.deliveries.noticeId))
    .where(eq(t.deliveries.token, token));
  return r?.orgId ?? null;
}
