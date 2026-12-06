"use server";

import { asTeacher } from "@/lib/format";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { htmlToText, sanitizeNoticeHtml } from "@/lib/rich-text";
import { BlobPhotoStore } from "@/server/blob-store";
import { createLetter, deleteLetter, submitReply } from "@/server/letters";
import { RuleError } from "@/server/orgs";
import { requireViewer, scopeOf } from "@/server/viewer";

export type FormState = { error?: string; ok?: string } | null;
const store = () => new BlobPhotoStore("signatures");

export async function createLetterAction(_p: FormState, fd: FormData): Promise<FormState> {
  const v = await requireViewer();
  const raw = String(fd.get("bodyHtml") ?? "");
  const bodyHtml = raw.trim() ? sanitizeNoticeHtml(raw) : null;
  let id: number;
  try {
    id = await createLetter(v.db, scopeOf(v), {
      title: String(fd.get("title") ?? ""),
      body: bodyHtml ? htmlToText(bodyHtml) : "",
      bodyHtml,
      classIds: fd.getAll("classId").map(Number),
      questions: JSON.parse(String(fd.get("questions") ?? "[]")),
      needSignature: fd.get("needSignature") === "1",
      deadline: String(fd.get("deadline") ?? ""),
      author: v.ctx.kind === "admin" ? `${v.orgName} 관리자` : `${asTeacher(v.teacherName)}`,
    });
  } catch (e) {
    if (e instanceof RuleError) return { error: e.message };
    if (e instanceof SyntaxError) return { error: "질문 정보를 읽을 수 없어요" };
    throw e;
  }
  revalidatePath("/letters");
  redirect(`/letters/${id}`);
}

export async function replyAction(_p: FormState, fd: FormData): Promise<FormState> {
  const v = await requireViewer();
  const letterId = Number(fd.get("letterId"));
  try {
    await submitReply(v.db, store(), { ...scopeOf(v), childId: v.child?.id ?? null }, letterId, {
      childId: Number(fd.get("childId")),
      answers: JSON.parse(String(fd.get("answers") ?? "{}")),
      signature: String(fd.get("signature") ?? ""),
      signedName: String(fd.get("signedName") ?? ""),
    });
  } catch (e) {
    if (e instanceof RuleError) return { error: e.message };
    if (e instanceof SyntaxError) return { error: "답을 읽을 수 없어요" };
    throw e;
  }
  revalidatePath("/letters");
  revalidatePath(`/letters/${letterId}`);
  return { ok: "회신을 보냈어요. 마감 전까지 고칠 수 있어요." };
}

export async function deleteLetterAction(fd: FormData) {
  const v = await requireViewer();
  if (fd.get("sure") !== "1") return;
  try {
    await deleteLetter(v.db, store(), scopeOf(v), Number(fd.get("id")));
  } catch (e) {
    if (e instanceof RuleError) redirect(`/letters?err=${encodeURIComponent(e.message)}`);
    throw e;
  }
  revalidatePath("/letters");
  redirect("/letters");
}
