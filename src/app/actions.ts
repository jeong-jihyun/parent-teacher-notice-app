"use server";

import { asTeacher } from "@/lib/format";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { deleteNotice, editNotice, NoticeError, openByToken, publish } from "@/engine";
import { eq } from "drizzle-orm";
import * as t from "@/db/schema";
import { signOut } from "@/auth";
import { CTX_COOKIE, requireViewer, repoFor, photoStore } from "@/server/viewer";
import { RuleError, setConsent } from "@/server/orgs";
import { htmlToText, sanitizeNoticeHtml } from "@/lib/rich-text";
import { clearProfilePhoto, setProfilePhoto } from "@/server/avatar";
import { BlobPhotoStore } from "@/server/blob-store";
import { checkUploadedFiles, noticeFiles, removeBlobs, setNoticeFiles } from "@/server/notice-files";

/** 역할 전환(관리자·선생님·보호자) — 내가 가진 역할 중에서만 고를 수 있다. */
export async function switchContext(formData: FormData) {
  const v = await requireViewer();
  const want = String(formData.get("ctx") ?? "");
  if (v.contexts.some((c) => `${c.kind}:${c.id}` === want)) {
    (await cookies()).set(CTX_COOKIE, want, { path: "/", sameSite: "lax", httpOnly: true, secure: true, maxAge: 60 * 60 * 24 * 180 });
  }
  revalidatePath("/", "layout");
  redirect("/");
}

export async function logout() {
  (await cookies()).delete(CTX_COOKIE);
  await signOut({ redirectTo: "/login" });
}

/** 보호자 '확인했어요' — 처음 누른 시각만 기록(엔진 규칙). */
export async function markRead(formData: FormData) {
  const noticeId = Number(formData.get("noticeId"));
  const v = await requireViewer();
  if (!v.child) return;
  const repo = repoFor(v);
  const d = (await repo.deliveriesForNotice(noticeId)).find((x) => x.guardianId === v.child!.id);
  if (d) await openByToken(repo, d.token);
  revalidatePath("/", "layout");
}

/** 보호자 본인이 사진 공개 동의를 바꾼다(변경 기록이 남는다). */
export async function changeMyConsent(formData: FormData) {
  const v = await requireViewer();
  if (!v.child) return;
  await setConsent(v.db, v.userId, v.child.id, formData.get("ok") === "1");
  revalidatePath("/", "layout");
}

export type PublishState = { error?: string; blocked?: string[] } | null;

export async function publishNotice(_prev: PublishState, formData: FormData): Promise<PublishState> {
  const v = await requireViewer();
  const classId = Number(formData.get("classId"));
  const cls = v.classes.find((c) => c.id === classId);
  if (!cls || !v.writable.includes(classId)) return { error: "이 반에는 알림장을 쓸 수 없어요." };
  const files = formData.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0).slice(0, 10);
  const author = v.ctx.kind === "admin" ? `${v.orgName} 관리자` : `${cls.name} ${asTeacher(v.teacherName)}`;
  // 서식 본문은 서버에서 다시 정제하고, 글자 수 규칙은 글자만 뽑아 검사한다.
  const rawHtml = String(formData.get("bodyHtml") ?? "");
  const bodyHtml = rawHtml.trim() ? sanitizeNoticeHtml(rawHtml) : null;
  const body = bodyHtml ? htmlToText(bodyHtml) : String(formData.get("body") ?? "");
  let noticeId: number;
  let attached;
  try {
    attached = await checkUploadedFiles(String(formData.get("files") ?? "[]"));
  } catch (e) {
    if (e instanceof RuleError) return { error: e.message };
    throw e;
  }
  try {
    const r = await publish(repoFor(v), photoStore(), {
      className: cls.name,
      kind: formData.get("kind") === "announcement" ? "announcement" : "notice",
      author,
      title: String(formData.get("title") ?? ""),
      body,
      bodyHtml,
      items: String(formData.get("items") ?? ""),
      important: formData.get("important") === "1",
      photos: await Promise.all(files.map(async (f) => ({ name: f.name, data: new Uint8Array(await f.arrayBuffer()) }))),
      kidsInPhotos: formData.getAll("kids").map(String),
      sender: null, // 실제 발송 없음
    });
    noticeId = r.noticeId;
    if (formData.get("kind") === "announcement" && formData.get("isPublic") === "1") await v.db.update(t.notices).set({ isPublic: true }).where(eq(t.notices.id, noticeId));
    if (attached.length) await setNoticeFiles(v.db, v.orgId, noticeId, attached);
  } catch (e) {
    if (e instanceof NoticeError) {
      const msg = e.message.includes("등록된 보호자가 없습니다") ? "이 반에 등록된 아이가 없어요. 관리자 화면에서 명단을 먼저 넣어 주세요." : e.message;
      return { error: msg, blocked: (e.details?.blockedChildren as string[] | undefined) ?? undefined };
    }
    if (e instanceof RuleError) return { error: e.message };
    throw e;
  }
  revalidatePath("/", "layout");
  redirect(`/notices/${noticeId}`);
}

export type PhotoState = { error?: string; ok?: boolean } | null;

/** 내 프로필 사진 바꾸기(교직원). 위치정보는 서버에서 지운다. */
export async function uploadMyPhoto(_prev: PhotoState, formData: FormData): Promise<PhotoState> {
  const v = await requireViewer();
  if (v.ctx.kind === "guardian") return { error: "프로필 사진은 선생님·관리자만 올릴 수 있어요." };
  const f = formData.get("photo");
  if (!(f instanceof File) || !f.size) return { error: "사진을 골라 주세요." };
  try {
    await setProfilePhoto(v.db, new BlobPhotoStore("profiles"), v.userId, new Uint8Array(await f.arrayBuffer()));
  } catch (e) {
    if (e instanceof RuleError) return { error: e.message };
    throw e;
  }
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function removeMyPhoto() {
  const v = await requireViewer();
  await clearProfilePhoto(v.db, new BlobPhotoStore("profiles"), v.userId);
  revalidatePath("/", "layout");
}

/** 알림장 고치기: 그 반에 쓸 수 있는 사람(담당 선생님·관리자)만 */
export async function editNoticeAction(_prev: PublishState, formData: FormData): Promise<PublishState> {
  const v = await requireViewer();
  const repo = repoFor(v);
  const noticeId = Number(formData.get("noticeId"));
  const n = Number.isInteger(noticeId) ? await repo.noticeById(noticeId) : null;
  if (!n || !v.writable.includes(n.classId)) return { error: "이 알림장은 고칠 수 없어요." };
  const files = formData.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0).slice(0, 10);
  const rawHtml = String(formData.get("bodyHtml") ?? "");
  const bodyHtml = rawHtml.trim() ? sanitizeNoticeHtml(rawHtml) : null;
  const body = bodyHtml ? htmlToText(bodyHtml) : String(formData.get("body") ?? "");
  const before = await noticeFiles(v.db, noticeId);
  const keepFiles = new Set(formData.getAll("keepFile").map(String));
  let added;
  try {
    added = await checkUploadedFiles(String(formData.get("files") ?? "[]"));
    if (before.filter((f) => keepFiles.has(f.key)).length + added.length > 5) throw new RuleError("첨부파일은 5개까지 올릴 수 있어요");
  } catch (e) {
    if (e instanceof RuleError) return { error: e.message };
    throw e;
  }
  try {
    await editNotice(repo, photoStore(), {
      noticeId,
      title: String(formData.get("title") ?? ""),
      body,
      bodyHtml,
      items: String(formData.get("items") ?? ""),
      important: formData.get("important") === "1",
      keepPhotoKeys: formData.getAll("keep").map(String),
      photos: await Promise.all(files.map(async (f) => ({ name: f.name, data: new Uint8Array(await f.arrayBuffer()) }))),
      kidsInPhotos: formData.getAll("kids").map(String),
    });
    await setNoticeFiles(v.db, v.orgId, noticeId, [...before.filter((f) => keepFiles.has(f.key)), ...added]);
    await v.db.update(t.notices).set({ isPublic: n.kind === "announcement" && formData.get("isPublic") === "1" }).where(eq(t.notices.id, noticeId));
    await removeBlobs(before.filter((f) => !keepFiles.has(f.key)).map((f) => f.key));
  } catch (e) {
    if (e instanceof NoticeError) return { error: e.message, blocked: (e.details?.blockedChildren as string[] | undefined) ?? undefined };
    throw e;
  }
  revalidatePath("/", "layout");
  redirect(`/${n.kind === "announcement" ? "announcements" : "notices"}/${noticeId}`);
}

/** 알림장 지우기(확인 체크 필요) */
export async function deleteNoticeAction(formData: FormData) {
  const v = await requireViewer();
  const repo = repoFor(v);
  const noticeId = Number(formData.get("noticeId"));
  const n = Number.isInteger(noticeId) ? await repo.noticeById(noticeId) : null;
  if (!n || !v.writable.includes(n.classId) || formData.get("sure") !== "1") return;
  const files = await noticeFiles(v.db, noticeId);
  await deleteNotice(repo, photoStore(), noticeId);
  await removeBlobs(files.map((f) => f.key));
  revalidatePath("/", "layout");
  redirect(n.kind === "announcement" ? "/announcements" : "/notices");
}
