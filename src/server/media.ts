/**
 * 앨범·동영상. 동영상은 Cloudflare R2(최고관리자가 지급한 기관만, 최대 2곳, 매달 올린 양으로 용량 계산, 선생님만 올리기).
 * 사진은 알림장 사진과 같은 길(동의 확인 → EXIF 제거 → 비공개 저장).
 */
import { randomBytes } from "node:crypto";
import { and, desc, eq, inArray, lt, sql } from "drizzle-orm";
import type { Db } from "@/db";
import * as t from "@/db/schema";
import { hasLocation, topLevelBoxes } from "@/lib/mp4meta";
import { assertOperator, RuleError } from "./orgs";

export const GB = 1024 ** 3;
export const MAX_VIDEO_BYTES = 300 * 1024 * 1024;
export const MAX_VIDEO_SECONDS = 180;
export const MAX_GRANTS = 2;
export const totalPoolBytes = () => (Number(process.env.R2_TOTAL_GB) || 10) * GB;
export const monthKst = (now = Date.now()) => new Date(now + 9 * 3_600_000).toISOString().slice(0, 7);

/** 동영상 저장소(R2). 시험에서는 가짜를 꽂는다. */
export interface VideoStorage {
  presignPut(key: string, contentType: string, bytes: number): Promise<string>;
  presignGet(key: string): Promise<string>;
  size(key: string): Promise<number | null>;
  read(key: string, start: number, end: number): Promise<Uint8Array>;
  remove(key: string): Promise<void>;
}

// ===== 지급(최고관리자) =====
export async function grantMedia(db: Db, operatorId: string, orgId: number, gb: number) {
  await assertOperator(db, operatorId);
  const bytes = Math.round(gb * GB);
  if (!(bytes > 0)) throw new RuleError("지급할 용량을 GB로 적어 주세요");
  const [o] = await db.select().from(t.orgs).where(eq(t.orgs.id, orgId));
  if (!o || o.status !== "active") throw new RuleError("이용 중인 기관에만 지급할 수 있어요");
  const all = await db.select().from(t.mediaGrants);
  const others = all.filter((g) => g.orgId !== orgId);
  if (others.length >= MAX_GRANTS) throw new RuleError(`동영상 저장소는 최대 ${MAX_GRANTS}곳까지만 지급할 수 있어요`);
  const used = others.reduce((n, g) => n + g.monthlyBytes, 0);
  if (used + bytes > totalPoolBytes()) throw new RuleError(`나눠 줄 수 있는 용량이 ${((totalPoolBytes() - used) / GB).toFixed(1)}GB 남았어요`);
  await db
    .insert(t.mediaGrants)
    .values({ orgId, monthlyBytes: bytes, grantedBy: operatorId })
    .onConflictDoUpdate({ target: t.mediaGrants.orgId, set: { monthlyBytes: bytes, grantedBy: operatorId } });
}

export async function revokeMedia(db: Db, operatorId: string, orgId: number) {
  await assertOperator(db, operatorId);
  await db.delete(t.mediaGrants).where(eq(t.mediaGrants.orgId, orgId));
}

export async function usedThisMonth(db: Db, orgId: number, month = monthKst()) {
  const [u] = await db.select().from(t.mediaUsage).where(and(eq(t.mediaUsage.orgId, orgId), eq(t.mediaUsage.month, month)));
  return u?.bytes ?? 0;
}

async function addUsage(db: Db, orgId: number, delta: number, month = monthKst()) {
  await db
    .insert(t.mediaUsage)
    .values({ orgId, month, bytes: Math.max(0, delta) })
    .onConflictDoUpdate({ target: [t.mediaUsage.orgId, t.mediaUsage.month], set: { bytes: sql`greatest(0, ${t.mediaUsage.bytes} + ${delta})` } });
}

/** 기관의 이번 달 용량: 지급 − 이번 달 올린 양 = 남은 양 */
export async function quotaOf(db: Db, orgId: number, month = monthKst()) {
  const [g] = await db.select().from(t.mediaGrants).where(eq(t.mediaGrants.orgId, orgId));
  if (!g) return null;
  const used = await usedThisMonth(db, orgId, month);
  const [stored] = await db.select({ n: sql<number>`coalesce(sum(${t.media.bytes}), 0)::bigint` }).from(t.media).where(and(eq(t.media.orgId, orgId), eq(t.media.kind, "video")));
  return { granted: g.monthlyBytes, used, left: Math.max(0, g.monthlyBytes - used), stored: Number(stored.n) };
}

/** 최고관리자 화면용: 지급 현황과 전체 저장량 */
export async function grantsOverview(db: Db) {
  const grants = await db.select({ orgId: t.mediaGrants.orgId, monthlyBytes: t.mediaGrants.monthlyBytes, name: t.orgs.name }).from(t.mediaGrants).innerJoin(t.orgs, eq(t.orgs.id, t.mediaGrants.orgId));
  const rows = [];
  for (const g of grants) rows.push({ ...g, quota: (await quotaOf(db, g.orgId))! });
  const [stored] = await db.select({ n: sql<number>`coalesce(sum(${t.media.bytes}), 0)::bigint` }).from(t.media).where(eq(t.media.kind, "video"));
  return { pool: totalPoolBytes(), granted: grants.reduce((n, g) => n + g.monthlyBytes, 0), storedAll: Number(stored.n), rows };
}

// ===== 사진 동의 확인(동영상·앨범 사진 공용) =====
/** 올린 사람이 '아이가 나오지 않은 사진·영상'이라고 확인했을 때 kids 대신 보내는 표시 */
export const NO_KIDS = "__none__";

export async function checkKids(db: Db, classId: number, kidsIn: string[]) {
  const kids = [...new Set(kidsIn.map((k) => k.trim()).filter(Boolean))];
  if (kids.length === 1 && kids[0] === NO_KIDS) return [];
  if (kids.includes(NO_KIDS)) throw new RuleError("'아이가 나오지 않음'과 아이 이름을 함께 고를 수 없어요");
  if (!kids.length) throw new RuleError("영상·사진에 나온 아이를 골라 주세요(사진 공개 동의 확인용)");
  const rows = await db.select({ name: t.children.name, ok: t.children.photoOk }).from(t.children).where(and(eq(t.children.classId, classId), eq(t.children.active, true), inArray(t.children.name, kids)));
  const missing = kids.filter((k) => !rows.some((r) => r.name === k));
  if (missing.length) throw new RuleError(`반에 없는 아이예요: ${missing.join(", ")}`);
  const blocked = kids.filter((k) => !rows.some((r) => r.name === k && r.ok));
  if (blocked.length) throw new RuleError(`사진 공개에 동의하지 않은 아이가 있어 올릴 수 없어요: ${blocked.join(", ")}`);
  return kids;
}

// ===== 동영상 올리기(선생님만) =====
export type MediaScope = { orgId: number; userId: string; role: "admin" | "teacher" | "guardian"; writable: number[]; classes: number[] };

const VIDEO_TYPES: Record<string, string> = { "video/mp4": "mp4", "video/quicktime": "mov" };

export async function startVideoUpload(
  db: Db,
  store: VideoStorage,
  s: MediaScope,
  v: { classId: number; bytes: number; seconds: number; contentType: string; kids: string[]; caption?: string },
) {
  if (s.role !== "teacher") throw new RuleError("동영상은 선생님만 올릴 수 있어요");
  if (!s.writable.includes(v.classId)) throw new RuleError("이 반에는 올릴 수 없어요");
  const ext = VIDEO_TYPES[v.contentType];
  if (!ext) throw new RuleError("MP4·MOV 동영상만 올릴 수 있어요");
  if (!(v.bytes > 0) || v.bytes > MAX_VIDEO_BYTES) throw new RuleError("동영상은 한 편에 300MB까지 올릴 수 있어요");
  if (!(v.seconds > 0) || v.seconds > MAX_VIDEO_SECONDS + 1) throw new RuleError("동영상은 3분까지 올릴 수 있어요");
  const q = await quotaOf(db, s.orgId);
  if (!q) throw new RuleError("이 기관에는 동영상 저장소가 아직 지급되지 않았어요. 최고관리자에게 요청해 주세요");
  if (v.bytes > q.left) throw new RuleError(`이번 달 남은 용량(${(q.left / 1024 / 1024).toFixed(0)}MB)보다 큰 영상이에요`);
  const kids = await checkKids(db, v.classId, v.kids);
  await cleanupStale(db, store, s.orgId);
  const key = `videos/${s.orgId}/${randomBytes(12).toString("base64url")}.${ext}`;
  const [row] = await db
    .insert(t.media)
    .values({ orgId: s.orgId, classId: v.classId, kind: "video", key, bytes: v.bytes, seconds: Math.round(v.seconds), caption: v.caption?.trim().slice(0, 200) || null, kids, status: "uploading", createdBy: s.userId })
    .returning({ id: t.media.id });
  await addUsage(db, s.orgId, v.bytes); // 미리 잡아 둔다(확인 실패 시 돌려준다)
  return { id: row.id, url: await store.presignPut(key, v.contentType, v.bytes) };
}

/** 다 올라간 뒤 서버가 다시 확인: 실제 크기, 위치정보가 남아 있지 않은지 */
export async function finishVideoUpload(db: Db, store: VideoStorage, s: MediaScope, id: number) {
  const [m] = await db.select().from(t.media).where(and(eq(t.media.id, id), eq(t.media.orgId, s.orgId)));
  if (!m || m.kind !== "video" || m.status !== "uploading" || m.createdBy !== s.userId) throw new RuleError("올리던 동영상을 찾을 수 없어요");
  const fail = async (msg: string) => {
    await store.remove(m.key!).catch(() => {});
    await db.delete(t.media).where(eq(t.media.id, id));
    await addUsage(db, s.orgId, -m.bytes);
    throw new RuleError(msg);
  };
  const size = await store.size(m.key!);
  if (size === null) return fail("동영상이 다 올라가지 않았어요. 다시 올려 주세요");
  if (size > m.bytes) return fail("처음 알려 준 크기보다 큰 파일이에요");
  const boxes = await topLevelBoxes(size, (a, b) => store.read(m.key!, a, b));
  const moov = boxes.find((b) => b.type === "moov");
  if (!moov) return fail("동영상 형식을 알아볼 수 없어요");
  if (moov.size > 32 * 1024 * 1024) return fail("동영상 정보가 너무 커서 확인할 수 없어요");
  const moovBuf = await store.read(m.key!, moov.start, moov.start + moov.size);
  if (hasLocation(moovBuf)) return fail("동영상에 촬영 위치 정보가 남아 있어 올리지 않았어요");
  await db.update(t.media).set({ status: "ready", bytes: size }).where(eq(t.media.id, id));
  if (size < m.bytes) await addUsage(db, s.orgId, size - m.bytes);
}

/** 한 시간 넘게 끝나지 않은 업로드는 지우고 용량을 돌려준다 */
async function cleanupStale(db: Db, store: VideoStorage, orgId: number) {
  const old = await db.select().from(t.media).where(and(eq(t.media.orgId, orgId), eq(t.media.status, "uploading"), lt(t.media.createdAt, new Date(Date.now() - 3_600_000).toISOString())));
  for (const m of old) {
    await store.remove(m.key!).catch(() => {});
    await db.delete(t.media).where(eq(t.media.id, m.id));
    await addUsage(db, orgId, -m.bytes);
  }
}

// ===== 앨범 =====
export async function listAlbum(db: Db, s: MediaScope, classId?: number) {
  const classes = classId ? s.classes.filter((c) => c === classId) : s.classes;
  if (!classes.length) return [];
  return db.select().from(t.media).where(and(eq(t.media.orgId, s.orgId), eq(t.media.status, "ready"), inArray(t.media.classId, classes))).orderBy(desc(t.media.createdAt), desc(t.media.id));
}

export async function mediaFor(db: Db, s: MediaScope, id: number) {
  const [m] = await db.select().from(t.media).where(and(eq(t.media.id, id), eq(t.media.orgId, s.orgId)));
  return m && m.status === "ready" && s.classes.includes(m.classId) ? m : null;
}

export async function addYoutube(db: Db, s: MediaScope, classId: number, id: string, caption?: string) {
  if (s.role === "guardian" || !s.writable.includes(classId)) throw new RuleError("이 반 앨범에는 올릴 수 없어요");
  if (!/^[\w-]{6,20}$/.test(id)) throw new RuleError("유튜브 영상 주소를 붙여 넣어 주세요");
  await db.insert(t.media).values({ orgId: s.orgId, classId, kind: "youtube", key: id, caption: caption?.trim().slice(0, 200) || null, createdBy: s.userId });
}

export async function addAlbumPhotos(db: Db, s: MediaScope, classId: number, kids: string[], photos: { key: string; bytes: number }[], caption?: string) {
  if (s.role === "guardian" || !s.writable.includes(classId)) throw new RuleError("이 반 앨범에는 올릴 수 없어요");
  const k = await checkKids(db, classId, kids);
  for (const p of photos) await db.insert(t.media).values({ orgId: s.orgId, classId, kind: "photo", key: p.key, bytes: p.bytes, kids: k, caption: caption?.trim().slice(0, 200) || null, createdBy: s.userId });
}

/** 앨범 항목 지우기: 그 반에 쓸 수 있는 사람. 지워도 이번 달 올린 양은 줄지 않는다. */
export async function deleteMedia(db: Db, s: MediaScope, id: number, removeVideo: (k: string) => Promise<void>, removePhoto: (k: string) => Promise<void>) {
  const [m] = await db.select().from(t.media).where(and(eq(t.media.id, id), eq(t.media.orgId, s.orgId)));
  if (!m || s.role === "guardian" || !s.writable.includes(m.classId)) throw new RuleError("이 항목은 지울 수 없어요");
  await db.delete(t.media).where(eq(t.media.id, id));
  if (m.kind === "video" && m.key) await removeVideo(m.key).catch(() => {});
  if (m.kind === "photo" && m.key) await removePhoto(m.key).catch(() => {});
}
