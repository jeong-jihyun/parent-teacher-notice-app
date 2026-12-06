"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cleanPhoto, NoticeError } from "@/engine";
import { youtubeId } from "@/lib/rich-text";
import { BlobPhotoStore } from "@/server/blob-store";
import { addAlbumPhotos, addYoutube, checkKids, deleteMedia, finishVideoUpload, startVideoUpload } from "@/server/media";
import { RuleError } from "@/server/orgs";
import { r2Ready, r2Storage } from "@/server/r2";
import { mediaScopeOf, requireViewer } from "@/server/viewer";

export type UploadStart = { error?: string; id?: number; url?: string };

export async function startVideoAction(input: { classId: number; bytes: number; seconds: number; contentType: string; kids: string[]; caption: string }): Promise<UploadStart> {
  const v = await requireViewer();
  if (!r2Ready()) return { error: "동영상 저장소 설정이 아직 끝나지 않았어요" };
  try {
    return await startVideoUpload(v.db, r2Storage, mediaScopeOf(v), input);
  } catch (e) {
    if (e instanceof RuleError) return { error: e.message };
    throw e;
  }
}

export async function finishVideoAction(id: number): Promise<{ error?: string }> {
  const v = await requireViewer();
  try {
    await finishVideoUpload(v.db, r2Storage, mediaScopeOf(v), id);
  } catch (e) {
    if (e instanceof RuleError) return { error: e.message };
    throw e;
  }
  revalidatePath("/album");
  return {};
}

export type FormState = { error?: string; ok?: string } | null;

export async function addPhotosAction(_p: FormState, fd: FormData): Promise<FormState> {
  const v = await requireViewer();
  const s = mediaScopeOf(v);
  const classId = Number(fd.get("classId"));
  const files = fd.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0).slice(0, 10);
  if (!files.length) return { error: "사진을 골라 주세요" };
  const store = new BlobPhotoStore("album");
  const saved: { key: string; bytes: number }[] = [];
  try {
    if (s.role === "guardian" || !s.writable.includes(classId)) throw new RuleError("이 반 앨범에는 올릴 수 없어요");
    await checkKids(v.db, classId, fd.getAll("kids").map(String)); // 저장 전에 동의부터 확인
    for (const f of files) {
      const c = await cleanPhoto(f.name || "photo.jpg", new Uint8Array(await f.arrayBuffer()));
      saved.push({ key: await store.put("album", c.format, c.data), bytes: c.data.byteLength });
    }
    await addAlbumPhotos(v.db, s, classId, fd.getAll("kids").map(String), saved, String(fd.get("caption") ?? ""));
  } catch (e) {
    await Promise.allSettled(saved.map((p) => store.delete(p.key)));
    if (e instanceof RuleError || e instanceof NoticeError) return { error: e.message };
    throw e;
  }
  revalidatePath("/album");
  return { ok: `사진 ${saved.length}장을 앨범에 올렸어요` };
}

export async function addYoutubeAction(_p: FormState, fd: FormData): Promise<FormState> {
  const v = await requireViewer();
  const id = youtubeId(String(fd.get("url") ?? ""));
  try {
    if (!id) throw new RuleError("유튜브 영상 주소를 붙여 넣어 주세요");
    await addYoutube(v.db, mediaScopeOf(v), Number(fd.get("classId")), id, String(fd.get("caption") ?? ""));
  } catch (e) {
    if (e instanceof RuleError) return { error: e.message };
    throw e;
  }
  revalidatePath("/album");
  return { ok: "유튜브 영상을 앨범에 넣었어요" };
}

export async function deleteMediaAction(fd: FormData) {
  const v = await requireViewer();
  const photos = new BlobPhotoStore("album");
  try {
    await deleteMedia(v.db, mediaScopeOf(v), Number(fd.get("id")), (k) => r2Storage.remove(k), (k) => photos.delete(k));
  } catch (e) {
    if (e instanceof RuleError) redirect(`/album?err=${encodeURIComponent(e.message)}`);
    throw e;
  }
  revalidatePath("/album");
  redirect("/album");
}
