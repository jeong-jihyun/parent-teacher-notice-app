import type { ClassRow, DeliveryRow, DeliveryStatus, GuardianRow, NoticeRow, StoredPhoto } from "./types";

/**
 * 저장소 인터페이스. 2단계는 메모리 구현만 두고, 4단계에서 Neon Postgres 구현을 추가한다.
 * 엔진은 이 인터페이스에만 의존한다.
 */
export interface Repo {
  /** fn 안의 쓰기는 모두 반영되거나, 예외 시 하나도 반영되지 않는다. */
  transaction<T>(fn: (tx: Repo) => Promise<T>): Promise<T>;

  addClass(name: string): Promise<ClassRow>;
  findClassByName(name: string): Promise<ClassRow | null>;
  listClasses(): Promise<ClassRow[]>;

  insertGuardian(g: Omit<GuardianRow, "id">): Promise<GuardianRow>;
  findGuardian(classId: number, child: string, phone: string): Promise<GuardianRow | null>;
  activeGuardians(classId: number): Promise<GuardianRow[]>;
  guardianById(id: number): Promise<GuardianRow | null>;

  insertNotice(n: Omit<NoticeRow, "id">): Promise<NoticeRow>;
  noticeById(id: number): Promise<NoticeRow | null>;
  listNotices(classId: number): Promise<NoticeRow[]>; // 최신순
  updateNotice(id: number, patch: Partial<Pick<NoticeRow, "title" | "body" | "bodyHtml" | "items" | "important" | "photos" | "updated">>): Promise<void>;
  /** 알림장과 그 전달 기록을 지운다 */
  deleteNotice(id: number): Promise<void>;
  countNotices(): Promise<number>;

  insertDelivery(d: Omit<DeliveryRow, "id">): Promise<DeliveryRow>;
  deliveryByToken(token: string): Promise<DeliveryRow | null>;
  deliveriesForNotice(noticeId: number): Promise<DeliveryRow[]>;
  updateDelivery(id: number, patch: { status?: DeliveryStatus; readAt?: string | null }): Promise<void>;
}

/** 정제된 사진 보관소. 7단계에서 Vercel Blob 구현을 추가한다. */
export interface PhotoStore {
  put(baseName: string, format: "jpeg" | "png", data: Uint8Array): Promise<string>;
  get(key: string): Promise<Uint8Array | null>;
  delete(key: string): Promise<void>;
}

type Tables = {
  classes: ClassRow[];
  guardians: GuardianRow[];
  notices: NoticeRow[];
  deliveries: DeliveryRow[];
  seq: Record<"classes" | "guardians" | "notices" | "deliveries", number>;
};

const empty = (): Tables => ({
  classes: [],
  guardians: [],
  notices: [],
  deliveries: [],
  seq: { classes: 0, guardians: 0, notices: 0, deliveries: 0 },
});

/** 메모리 저장소(테스트·점검 화면·CLI용). transaction은 스냅샷 후 실패 시 되돌린다. */
export class MemoryRepo implements Repo {
  protected t: Tables;

  constructor(initial?: Tables) {
    this.t = initial ?? empty();
  }

  snapshot(): Tables {
    return structuredClone(this.t);
  }

  /** 표마다 1부터 증가하는 번호(SQLite·Postgres와 같은 방식). */
  private next(table: keyof Tables["seq"]) {
    return ++this.t.seq[table];
  }

  async transaction<T>(fn: (tx: Repo) => Promise<T>): Promise<T> {
    const before = this.snapshot();
    try {
      return await fn(this);
    } catch (e) {
      this.t = before;
      throw e;
    }
  }

  async addClass(name: string) {
    const found = this.t.classes.find((c) => c.name === name);
    if (found) return { ...found };
    const row = { id: this.next("classes"), name };
    this.t.classes.push(row);
    return { ...row };
  }

  async findClassByName(name: string) {
    const c = this.t.classes.find((x) => x.name === name);
    return c ? { ...c } : null;
  }

  async listClasses() {
    return this.t.classes.map((c) => ({ ...c }));
  }

  async insertGuardian(g: Omit<GuardianRow, "id">) {
    const row = { ...g, id: this.next("guardians") };
    this.t.guardians.push(row);
    return { ...row };
  }

  async findGuardian(classId: number, child: string, phone: string) {
    const g = this.t.guardians.find((x) => x.classId === classId && x.child === child && x.phone === phone);
    return g ? { ...g } : null;
  }

  async activeGuardians(classId: number) {
    return this.t.guardians.filter((g) => g.classId === classId && g.active).map((g) => ({ ...g }));
  }

  async guardianById(id: number) {
    const g = this.t.guardians.find((x) => x.id === id);
    return g ? { ...g } : null;
  }

  async insertNotice(n: Omit<NoticeRow, "id">) {
    const row = { ...n, photos: n.photos.map((p: StoredPhoto) => ({ ...p })), id: this.next("notices") };
    this.t.notices.push(row);
    return structuredClone(row);
  }

  async noticeById(id: number) {
    const n = this.t.notices.find((x) => x.id === id);
    return n ? structuredClone(n) : null;
  }

  async listNotices(classId: number) {
    return this.t.notices
      .filter((n) => n.classId === classId)
      .sort((a, b) => b.created.localeCompare(a.created) || b.id - a.id)
      .map((n) => structuredClone(n));
  }

  async countNotices() {
    return this.t.notices.length;
  }

  async updateNotice(id: number, patch: Partial<Pick<NoticeRow, "title" | "body" | "bodyHtml" | "items" | "important" | "photos" | "updated">>) {
    const n = this.t.notices.find((x) => x.id === id);
    if (!n) throw new Error(`notice ${id} not found`);
    Object.assign(n, structuredClone(patch));
  }

  async deleteNotice(id: number) {
    this.t.notices = this.t.notices.filter((n) => n.id !== id);
    this.t.deliveries = this.t.deliveries.filter((d) => d.noticeId !== id);
  }

  async insertDelivery(d: Omit<DeliveryRow, "id">) {
    if (this.t.deliveries.some((x) => x.token === d.token)) throw new Error("token collision");
    const row = { ...d, id: this.next("deliveries") };
    this.t.deliveries.push(row);
    return { ...row };
  }

  async deliveryByToken(token: string) {
    const d = this.t.deliveries.find((x) => x.token === token);
    return d ? { ...d } : null;
  }

  async deliveriesForNotice(noticeId: number) {
    return this.t.deliveries.filter((d) => d.noticeId === noticeId).map((d) => ({ ...d }));
  }

  async updateDelivery(id: number, patch: { status?: DeliveryStatus; readAt?: string | null }) {
    const d = this.t.deliveries.find((x) => x.id === id);
    if (!d) throw new Error(`delivery ${id} not found`);
    Object.assign(d, patch);
  }
}

/** 메모리 사진 보관소. */
export class MemoryPhotoStore implements PhotoStore {
  readonly files = new Map<string, Uint8Array>();

  async put(baseName: string, format: "jpeg" | "png", data: Uint8Array) {
    let key = `${baseName}.${format === "jpeg" ? "jpg" : "png"}`;
    for (let i = 2; this.files.has(key); i++) key = `${baseName}-${i}.${format === "jpeg" ? "jpg" : "png"}`;
    this.files.set(key, data);
    return key;
  }

  async get(key: string) {
    return this.files.get(key) ?? null;
  }

  async delete(key: string) {
    this.files.delete(key);
  }
}
