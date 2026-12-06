/** 알림장 올리기·전달·읽음 확인. 문자/앱 푸시는 sender 함수를 꽂아서 보낸다(기본은 보내지 않음). */
import { randomBytes } from "node:crypto";
import { NoticeError } from "./errors";
import { classByName } from "./guardians";
import { baseName, cleanPhoto, type CleanPhoto } from "./photos";
import type { PhotoStore, Repo } from "./repo";
import type { DeliveryStatus, GuardianRow, NoticeKind, PhotoInput, Sender, StoredPhoto } from "./types";

export const MAX_TITLE = 60;
export const MAX_BODY = 2000;
export const DEFAULT_LINK_BASE = "https://example.invalid/n/";

/** 추측 불가능한 개인 링크 토큰(96비트, URL 안전 16자). */
export function newToken(): string {
  return randomBytes(12).toString("base64url");
}


/** 제목·내용·준비물 길이 규칙 */
function checkText(input: { title: string; body: string; items?: string | null }) {
  const title = input.title.trim();
  const body = input.body.trim();
  const items = input.items?.trim() || null;
  if (items && [...items].length > 200) throw new NoticeError("VALIDATION_ERROR", "준비물 안내는 200자 이하");
  if (!title || !body) throw new NoticeError("VALIDATION_ERROR", "제목과 내용이 필요합니다");
  if ([...title].length > MAX_TITLE) throw new NoticeError("VALIDATION_ERROR", `제목은 ${MAX_TITLE}자 이하`);
  if ([...body].length > MAX_BODY) throw new NoticeError("VALIDATION_ERROR", `내용은 ${MAX_BODY}자 이하`);
  return { title, body, items };
}

/** 사진 동의 확인: 새 사진이 있으면 사진 속 아이를 받아, 동의 없는 아이가 있으면 막는다 */
function checkConsent(guardians: GuardianRow[], photoCount: number, kidsInPhotos?: string[]) {
  if (!photoCount) return;
  const kids = (kidsInPhotos ?? []).map((k) => k.trim()).filter(Boolean);
  if (!kids.length) {
    throw new NoticeError("VALIDATION_ERROR", "사진에 나온 아이 이름을 알려 주세요(사진 동의 확인용, CLI는 --kids)");
  }
  const blocked: string[] = [];
  for (const kid of kids) {
    const g = guardians.filter((x) => x.child === kid);
    if (!g.length) throw new NoticeError("VALIDATION_ERROR", `반에 없는 아이 이름입니다: ${kid}`);
    if (!g.some((x) => x.photoOk)) blocked.push(kid);
  }
  if (blocked.length) {
    throw new NoticeError(
      "PHOTO_CONSENT_REQUIRED",
      "사진 공개 동의가 없는 아이가 있어 올릴 수 없습니다: " + blocked.join(", "),
      { blockedChildren: blocked },
    );
  }
}

export type PublishInput = {
  className: string;
  title: string;
  body: string;
  /** 서식 있는 본문(호출 쪽에서 정제한 HTML). 글자 수 규칙은 body로 검사한다. */
  bodyHtml?: string | null;
  kind?: NoticeKind;
  items?: string | null;
  important?: boolean;
  author?: string | null;
  photos?: PhotoInput[];
  kidsInPhotos?: string[];
  sender?: Sender | null;
  linkBase?: string;
  now?: Date;
};

export type PublishResult = { noticeId: number; guardians: number; sent: number; failed: number; photos: StoredPhoto[] };

/**
 * 알림장을 만들고 반 보호자 전원에게 전달 기록을 만든다.
 * 순서: 입력 검증 → 사진 동의 확인 → 사진 정제(EXIF 제거) → 사진 저장 → 알림장·전달 기록 저장(트랜잭션) → 발송 시도.
 * 사진에 나온 아이 중 보호자 동의가 없는 아이가 있으면 아무것도 저장하지 않는다.
 */
export async function publish(repo: Repo, photoStore: PhotoStore, input: PublishInput): Promise<PublishResult> {
  const { title, body, items } = checkText(input);

  const cls = await classByName(repo, input.className);
  const guardians = await repo.activeGuardians(cls.id);
  if (!guardians.length) throw new NoticeError("VALIDATION_ERROR", "이 반에 등록된 보호자가 없습니다");

  const photos = input.photos ?? [];
  checkConsent(guardians, photos.length, input.kidsInPhotos);

  // 위치 정보 제거는 저장 전에 항상 한다. 하나라도 실패하면 아무것도 저장하지 않는다.
  const cleaned: { name: string; photo: CleanPhoto }[] = [];
  for (const p of photos) cleaned.push({ name: p.name, photo: await cleanPhoto(p.name, p.data) });

  const stored: StoredPhoto[] = [];
  const created = (input.now ?? new Date()).toISOString();
  let saved;
  try {
    for (const c of cleaned) {
      const key = await photoStore.put(baseName(c.name), c.photo.format, c.photo.data);
      stored.push({ key, format: c.photo.format, width: c.photo.width, height: c.photo.height, bytes: c.photo.data.byteLength });
    }
    // 본문 속 사진(data-photo="순서")을 저장된 사진 열쇠로 바꾼다. 주소는 보여 줄 때 권한에 맞춰 만든다.
    const bodyHtml = input.bodyHtml
      ? input.bodyHtml.replace(/data-photo="(\d+)"/g, (_m, i: string) => (stored[Number(i)] ? `data-photo-key="${stored[Number(i)].key}"` : ""))
      : null;
    saved = await repo.transaction(async (tx) => {
      const n = await tx.insertNotice({ classId: cls.id, kind: input.kind ?? "notice", title, body, bodyHtml, items, important: !!input.important, author: input.author?.trim() || null, photos: stored, created });
      const ds = [];
      for (const g of guardians) {
        ds.push({ guardian: g, row: await tx.insertDelivery({ noticeId: n.id, guardianId: g.id, token: newToken(), status: "queued", readAt: null }) });
      }
      return { noticeId: n.id, deliveries: ds };
    });
  } catch (e) {
    // 저장 도중 실패하면 이미 올린 사진도 지워 '아무것도 저장하지 않음'을 지킨다.
    await Promise.allSettled(stored.map((p) => photoStore.delete(p.key)));
    throw e;
  }
  const { noticeId, deliveries } = saved;

  let sent = 0;
  let failed = 0;
  if (input.sender) {
    const linkBase = input.linkBase ?? DEFAULT_LINK_BASE;
    for (const { guardian, row } of deliveries) {
      try {
        await input.sender(guardian.phone, `[${cls.name}] ${title}\n${linkBase}${row.token}`);
        await repo.updateDelivery(row.id, { status: "sent" });
        sent++;
      } catch {
        await repo.updateDelivery(row.id, { status: "failed" });
        failed++;
      }
    }
  }
  return { noticeId, guardians: guardians.length, sent, failed, photos: stored };
}

export type OpenedNotice = { noticeId: number; title: string; body: string; bodyHtml: string | null; items: string | null; author: string | null; photos: StoredPhoto[]; created: string; readAt: string };

/** 보호자가 개인 링크를 열 때: 내용을 돌려주고 읽음으로 기록(처음 연 시각만 남김). */
export async function openByToken(repo: Repo, token: string, now?: Date): Promise<OpenedNotice> {
  const d = token ? await repo.deliveryByToken(token) : null;
  if (!d) throw new NoticeError("INVALID_GUARDIAN_TOKEN", "잘못된 링크입니다");
  const n = await repo.noticeById(d.noticeId);
  if (!n) throw new NoticeError("INVALID_GUARDIAN_TOKEN", "잘못된 링크입니다");
  let readAt = d.readAt;
  if (!readAt) {
    readAt = (now ?? new Date()).toISOString();
    await repo.updateDelivery(d.id, { readAt, status: "read" });
  }
  return { noticeId: n.id, title: n.title, body: n.body, bodyHtml: n.bodyHtml ?? null, items: n.items, author: n.author, photos: n.photos, created: n.created, readAt };
}

/** 실패·대기 전달을 다시 보낸다. 성공한 건수를 돌려준다. */
export async function retryFailed(repo: Repo, noticeId: number, sender: Sender, linkBase = DEFAULT_LINK_BASE): Promise<number> {
  const n = await repo.noticeById(noticeId);
  if (!n) throw new NoticeError("CLASS_OR_NOTICE_NOT_FOUND", `없는 알림장입니다: ${noticeId}`);
  let ok = 0;
  for (const d of await repo.deliveriesForNotice(noticeId)) {
    if (d.status !== "failed" && d.status !== "queued") continue;
    const g = await repo.guardianById(d.guardianId);
    if (!g) continue;
    try {
      await sender(g.phone, `${n.title}\n${linkBase}${d.token}`);
      await repo.updateDelivery(d.id, { status: "sent" });
      ok++;
    } catch {
      /* 실패는 그대로 둔다 */
    }
  }
  return ok;
}

export type NoticeStatus = { total: number; read: number; unread: string[]; failed: number };

export async function status(repo: Repo, noticeId: number): Promise<NoticeStatus> {
  const ds = await repo.deliveriesForNotice(noticeId);
  if (!ds.length) throw new NoticeError("CLASS_OR_NOTICE_NOT_FOUND", `없는 알림장입니다: ${noticeId}`);
  const rows = [];
  for (const d of ds) {
    const g = await repo.guardianById(d.guardianId);
    rows.push({ child: g?.child ?? "?", name: g?.name ?? "?", status: d.status });
  }
  rows.sort((a, b) => a.child.localeCompare(b.child, "ko"));
  const unread = rows.filter((r) => r.status !== "read").map((r) => `${r.child}(${r.name})`);
  return { total: rows.length, read: rows.length - unread.length, unread, failed: rows.filter((r) => r.status === "failed").length };
}

export type DeliveryItem = { deliveryId: number; guardianId: number; child: string; guardian: string; status: DeliveryStatus; readAt: string | null };

/** 보호자별 전달·읽음 목록(읽음 확인 화면용). 읽은 순서 → 미확인 순. */
export async function deliveryList(repo: Repo, noticeId: number): Promise<DeliveryItem[]> {
  const ds = await repo.deliveriesForNotice(noticeId);
  if (!ds.length) throw new NoticeError("CLASS_OR_NOTICE_NOT_FOUND", `없는 알림장입니다: ${noticeId}`);
  const out: DeliveryItem[] = [];
  for (const d of ds) {
    const g = await repo.guardianById(d.guardianId);
    out.push({ deliveryId: d.id, guardianId: d.guardianId, child: g?.child ?? "?", guardian: g?.name ?? "?", status: d.status, readAt: d.readAt });
  }
  return out.sort((a, b) => (a.readAt && b.readAt ? a.readAt.localeCompare(b.readAt) : a.readAt ? -1 : b.readAt ? 1 : a.child.localeCompare(b.child, "ko")));
}

export const MAX_PHOTOS = 10;

export type EditInput = {
  noticeId: number;
  title: string;
  body: string;
  /** 서식 본문: 새 사진은 data-photo="새 사진 순서", 남기는 사진은 data-photo-key="열쇠" */
  bodyHtml?: string | null;
  items?: string | null;
  important?: boolean;
  /** 남길 기존 사진 열쇠(나머지는 지운다) */
  keepPhotoKeys: string[];
  photos?: PhotoInput[];
  kidsInPhotos?: string[];
  now?: Date;
};

/**
 * 알림장 고치기. 새로 넣는 사진은 올릴 때와 똑같이 동의 확인 → 정제(EXIF 제거) → 저장을 거친다.
 * 읽음 기록은 그대로 두고, 수정 시각을 남긴다. 실패하면 새로 올린 사진을 지워 아무것도 바뀌지 않게 한다.
 */
export async function editNotice(repo: Repo, photoStore: PhotoStore, input: EditInput): Promise<{ removed: string[]; added: StoredPhoto[] }> {
  const n = await repo.noticeById(input.noticeId);
  if (!n) throw new NoticeError("CLASS_OR_NOTICE_NOT_FOUND", `없는 알림장입니다: ${input.noticeId}`);
  const { title, body, items } = checkText(input);
  const keep = n.photos.filter((p) => input.keepPhotoKeys.includes(p.key));
  const photos = input.photos ?? [];
  if (keep.length + photos.length > MAX_PHOTOS) throw new NoticeError("VALIDATION_ERROR", `사진은 최대 ${MAX_PHOTOS}장`);
  checkConsent(await repo.activeGuardians(n.classId), photos.length, input.kidsInPhotos);

  const cleaned: { name: string; photo: CleanPhoto }[] = [];
  for (const p of photos) cleaned.push({ name: p.name, photo: await cleanPhoto(p.name, p.data) });
  const added: StoredPhoto[] = [];
  try {
    for (const c of cleaned) {
      const key = await photoStore.put(baseName(c.name), c.photo.format, c.photo.data);
      added.push({ key, format: c.photo.format, width: c.photo.width, height: c.photo.height, bytes: c.photo.data.byteLength });
    }
    const allowed = new Set([...keep, ...added].map((p) => p.key));
    const bodyHtml = input.bodyHtml
      ? input.bodyHtml
          .replace(/data-photo="(\d+)"/g, (_m, i: string) => (added[Number(i)] ? `data-photo-key="${added[Number(i)].key}"` : ""))
          .replace(/data-photo-key="([^"]+)"/g, (m, k: string) => (allowed.has(k) ? m : ""))
      : null;
    await repo.transaction(async (tx) => {
      await tx.updateNotice(n.id, { title, body, bodyHtml, items, important: !!input.important, photos: [...keep, ...added], updated: (input.now ?? new Date()).toISOString() });
    });
  } catch (e) {
    await Promise.allSettled(added.map((p) => photoStore.delete(p.key)));
    throw e;
  }
  const removed = n.photos.filter((p) => !input.keepPhotoKeys.includes(p.key)).map((p) => p.key);
  await Promise.allSettled(removed.map((k) => photoStore.delete(k)));
  return { removed, added };
}

/** 알림장 지우기: 전달·읽음 기록과 사진까지 함께 지운다. */
export async function deleteNotice(repo: Repo, photoStore: PhotoStore, noticeId: number) {
  const n = await repo.noticeById(noticeId);
  if (!n) throw new NoticeError("CLASS_OR_NOTICE_NOT_FOUND", `없는 알림장입니다: ${noticeId}`);
  await repo.transaction((tx) => tx.deleteNotice(noticeId));
  await Promise.allSettled(n.photos.map((p) => photoStore.delete(p.key)));
}
