/** 선생님·관리자 프로필 사진: 정사각 400px JPEG로 다시 만들어(위치정보 등 메타데이터 제거) 비공개 저장소에 둔다. */
import sharp from "sharp";
import { and, eq } from "drizzle-orm";
import type { Db } from "@/db";
import * as t from "@/db/schema";
import type { PhotoStore } from "@/engine/repo";
import { RuleError } from "./orgs";

const MAX_BYTES = 8 * 1024 * 1024;

export async function makeAvatar(data: Uint8Array): Promise<Uint8Array> {
  if (data.byteLength > MAX_BYTES) throw new RuleError("사진이 너무 커요(8MB 이하)");
  try {
    const meta = await sharp(data).metadata();
    if (!meta.format || !["jpeg", "png", "webp", "heif"].includes(meta.format)) throw new Error("format");
    // rotate()로 방향만 반영하고, withMetadata()를 쓰지 않아 EXIF(위치 등)는 모두 빠진다.
    return new Uint8Array(await sharp(data).rotate().resize(400, 400, { fit: "cover", position: "attention" }).jpeg({ quality: 85 }).toBuffer());
  } catch {
    throw new RuleError("JPEG·PNG 사진만 올릴 수 있어요");
  }
}

export async function setProfilePhoto(db: Db, store: PhotoStore, userId: string, data: Uint8Array) {
  const img = await makeAvatar(data);
  const [u] = await db.select({ old: t.users.photoKey }).from(t.users).where(eq(t.users.id, userId));
  const key = await store.put(`p-${userId.slice(0, 8)}`, "jpeg", img);
  await db.update(t.users).set({ photoKey: key }).where(eq(t.users.id, userId));
  if (u?.old) await store.delete(u.old).catch(() => {});
  return key;
}

export async function clearProfilePhoto(db: Db, store: PhotoStore, userId: string) {
  const [u] = await db.select({ old: t.users.photoKey }).from(t.users).where(eq(t.users.id, userId));
  await db.update(t.users).set({ photoKey: null }).where(eq(t.users.id, userId));
  if (u?.old) await store.delete(u.old).catch(() => {});
}

/**
 * 프로필 사진을 볼 수 있는지: 본인 / 같은 기관의 교직원·보호자(그 사람이 그 기관 교직원일 때) / 그 사람이 쓴 알림장의 개인 링크 소지자
 */
export async function canSeeAvatar(db: Db, targetId: string, viewer: { userId: string; orgId: number } | null, token?: string | null) {
  if (viewer?.userId === targetId) return true;
  if (viewer) {
    const a = await db.select().from(t.orgTeachers).where(and(eq(t.orgTeachers.orgId, viewer.orgId), eq(t.orgTeachers.userId, targetId)));
    const b = await db.select().from(t.orgAdmins).where(and(eq(t.orgAdmins.orgId, viewer.orgId), eq(t.orgAdmins.userId, targetId)));
    if (a.length || b.length) return true;
  }
  if (token) {
    const r = await db
      .select({ id: t.deliveries.id })
      .from(t.deliveries)
      .innerJoin(t.notices, eq(t.notices.id, t.deliveries.noticeId))
      .where(and(eq(t.deliveries.token, token), eq(t.notices.authorUserId, targetId)));
    if (r.length) return true;
  }
  return false;
}

/** 알림장 작성자(프로필 사진 표시용) */
export async function noticeAuthor(db: Db, noticeId: number) {
  const [r] = await db
    .select({ userId: t.notices.authorUserId, photoKey: t.users.photoKey })
    .from(t.notices)
    .leftJoin(t.users, eq(t.users.id, t.notices.authorUserId))
    .where(eq(t.notices.id, noticeId));
  return r ?? { userId: null, photoKey: null };
}
