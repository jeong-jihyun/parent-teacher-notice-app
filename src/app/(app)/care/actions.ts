"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { BlobPhotoStore } from "@/server/blob-store";
import { deleteAbsence, markCareDone, saveAttendance, submitAbsence, submitCare } from "@/server/care";
import { RuleError } from "@/server/orgs";
import { careScopeOf, requireViewer } from "@/server/viewer";
import type { AttendStatus } from "@/db/schema";

export type CareState = { ok?: string; error?: string } | null;

async function guard(fn: () => Promise<string>): Promise<CareState> {
  try {
    const ok = await fn();
    revalidatePath("/", "layout");
    return { ok };
  } catch (e) {
    if (e instanceof RuleError) return { error: e.message };
    throw e;
  }
}

export async function submitCareAction(_: CareState, fd: FormData): Promise<CareState> {
  const v = await requireViewer();
  const kind = fd.get("kind") === "pickup" ? "pickup" : "medication";
  return guard(async () => {
    const data = Object.fromEntries([...fd.entries()].filter(([k]) => k.startsWith("d_")).map(([k, val]) => [k.slice(2), String(val)]));
    await submitCare(v.db, new BlobPhotoStore("care"), careScopeOf(v), kind, {
      childId: Number(fd.get("childId")), day: String(fd.get("day") ?? ""), data, signature: String(fd.get("signature") ?? ""), signedName: String(fd.get("signedName") ?? ""),
    });
    return kind === "medication" ? "투약의뢰서를 보냈어요. 선생님이 확인하면 여기에 표시돼요." : "귀가동의서를 보냈어요. 선생님이 확인하면 여기에 표시돼요.";
  });
}

export async function markDoneAction(fd: FormData) {
  const v = await requireViewer();
  const back = fd.get("back") === "pickup" ? "/pickup" : "/medication";
  const d = String(fd.get("d") ?? "");
  try {
    await markCareDone(v.db, careScopeOf(v), Number(fd.get("id")), String(fd.get("note") ?? ""));
  } catch (e) {
    if (e instanceof RuleError) redirect(`${back}?d=${d}&err=${encodeURIComponent(e.message)}`);
    throw e;
  }
  revalidatePath(back);
  redirect(`${back}?d=${d}&ok=${encodeURIComponent(back === "/pickup" ? "인계 완료로 표시했어요" : "투약 완료로 표시했어요")}`);
}

export async function saveAttendanceAction(_: CareState, fd: FormData): Promise<CareState> {
  const v = await requireViewer();
  return guard(async () => {
    const classId = Number(fd.get("classId"));
    const ids = fd.getAll("childId").map(Number);
    const rows = ids.map((id) => ({ childId: id, status: String(fd.get(`s_${id}`) ?? "present") as AttendStatus, note: String(fd.get(`n_${id}`) ?? "") }));
    await saveAttendance(v.db, careScopeOf(v), classId, String(fd.get("day") ?? ""), rows);
    return `${rows.length}명 출석을 저장했어요`;
  });
}

export async function absenceAction(_: CareState, fd: FormData): Promise<CareState> {
  const v = await requireViewer();
  return guard(async () => {
    await submitAbsence(v.db, careScopeOf(v), { childId: Number(fd.get("childId")), day: String(fd.get("day") ?? ""), kind: String(fd.get("kind") ?? ""), reason: String(fd.get("reason") ?? "") });
    return "선생님께 알렸어요. 출석부에 바로 보여요.";
  });
}

export async function deleteAbsenceAction(fd: FormData) {
  const v = await requireViewer();
  try {
    await deleteAbsence(v.db, careScopeOf(v), Number(fd.get("id")));
  } catch (e) {
    if (e instanceof RuleError) redirect(`/attendance?err=${encodeURIComponent(e.message)}`);
    throw e;
  }
  revalidatePath("/attendance");
  redirect("/attendance?ok=" + encodeURIComponent("알림을 지웠어요"));
}
