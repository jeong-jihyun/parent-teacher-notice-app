/** 알림장 첨부파일 저장·정리. 파일은 브라우저가 비공개 저장소로 바로 올리고, 여기서 실제로 있는지·크기·형식을 다시 확인한다. */
import { del, head } from "@vercel/blob";
import { and, eq } from "drizzle-orm";
import type { Db } from "@/db";
import * as t from "@/db/schema";
import type { NoticeFile } from "@/db/schema";
import { fileAllowed, MAX_FILE_BYTES, MAX_FILES, mimeFor } from "@/lib/files";
import { RuleError } from "./orgs";

type Check = (key: string) => Promise<{ size: number } | null>;
const blobCheck: Check = async (key) => {
  try {
    const h = await head(key);
    return { size: h.size };
  } catch {
    return null;
  }
};

/** 폼에서 받은 첨부 목록을 믿지 않고 하나씩 확인한다 */
export async function checkUploadedFiles(raw: string, check: Check = blobCheck): Promise<NoticeFile[]> {
  let list: unknown;
  try {
    list = JSON.parse(raw || "[]");
  } catch {
    throw new RuleError("첨부파일 정보를 읽을 수 없어요");
  }
  if (!Array.isArray(list)) throw new RuleError("첨부파일 정보를 읽을 수 없어요");
  if (list.length > MAX_FILES) throw new RuleError(`첨부파일은 ${MAX_FILES}개까지 올릴 수 있어요`);
  const out: NoticeFile[] = [];
  for (const it of list) {
    const key = String((it as { key?: unknown }).key ?? "");
    const name = String((it as { name?: unknown }).name ?? "").slice(0, 120);
    if (!key.startsWith("files/") || key.includes("..") || !fileAllowed(key) || !fileAllowed(name)) throw new RuleError(`올릴 수 없는 파일이에요: ${name}`);
    const real = await check(key);
    if (!real) throw new RuleError(`파일이 다 올라가지 않았어요: ${name}`);
    if (real.size > MAX_FILE_BYTES) throw new RuleError(`20MB가 넘는 파일이에요: ${name}`);
    out.push({ key, name, size: real.size, type: mimeFor(name) });
  }
  return out;
}

export async function setNoticeFiles(db: Db, orgId: number, noticeId: number, files: NoticeFile[]) {
  await db.update(t.notices).set({ files }).where(and(eq(t.notices.id, noticeId), eq(t.notices.orgId, orgId)));
}

export async function noticeFiles(db: Db, noticeId: number): Promise<NoticeFile[]> {
  const [r] = await db.select({ files: t.notices.files }).from(t.notices).where(eq(t.notices.id, noticeId));
  return r?.files ?? [];
}

export async function removeBlobs(keys: string[]) {
  if (keys.length) await del(keys).catch((e) => console.error("[files] delete failed", e));
}
