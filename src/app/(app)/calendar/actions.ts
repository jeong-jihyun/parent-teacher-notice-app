"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cleanPhoto } from "@/engine";
import { addEvent, deleteEvent, parseMealPaste, saveMeal, setMealPhoto, type Scope } from "@/server/calendar";
import { importCalendar, parseWorkbook } from "@/server/calendar-xlsx";
import { RuleError } from "@/server/orgs";
import { BlobPhotoStore } from "@/server/blob-store";
import { requireViewer, scopeOf, type Viewer } from "@/server/viewer";


const back = (fd: FormData) => {
  const d = String(fd.get("d") ?? "");
  return `/calendar?d=${/^\d{4}-\d{2}-\d{2}$/.test(d) ? d : ""}`;
};

async function run(fd: FormData, fn: (s: Scope, v: Viewer) => Promise<string>) {
  const v = await requireViewer();
  let msg = "";
  try {
    msg = await fn(scopeOf(v), v);
  } catch (e) {
    if (e instanceof RuleError) redirect(`${back(fd)}&err=${encodeURIComponent(e.message)}`);
    throw e;
  }
  revalidatePath("/calendar");
  redirect(`${back(fd)}&ok=${encodeURIComponent(msg)}`);
}

export async function addEventAction(fd: FormData) {
  await run(fd, async (s, v) => {
    const cls = String(fd.get("classId") ?? "");
    await addEvent(v.db, s, {
      title: String(fd.get("title") ?? ""),
      startsOn: String(fd.get("startsOn") ?? ""),
      endsOn: String(fd.get("endsOn") ?? ""),
      time: String(fd.get("time") ?? ""),
      note: String(fd.get("note") ?? ""),
      classId: cls ? Number(cls) : null,
      kind: fd.get("holiday") === "1" ? "holiday" : fd.get("major") === "1" ? "major" : "event",
    });
    return "일정을 올렸어요";
  });
}

export async function deleteEventAction(fd: FormData) {
  await run(fd, async (s, v) => {
    await deleteEvent(v.db, s, Number(fd.get("id")));
    return "일정을 지웠어요";
  });
}

export async function saveMealAction(fd: FormData) {
  await run(fd, async (s, v) => {
    await saveMeal(v.db, s, { day: String(fd.get("d") ?? ""), lunch: String(fd.get("lunch") ?? ""), snack: String(fd.get("snack") ?? ""), allergy: String(fd.get("allergy") ?? "") });
    return "식단을 저장했어요";
  });
}

export async function pasteMealsAction(fd: FormData) {
  await run(fd, async (s, v) => {
    const [y, m] = String(fd.get("month") ?? "").split("-").map(Number);
    const rows = parseMealPaste(String(fd.get("text") ?? ""), y, m);
    for (const r of rows) await saveMeal(v.db, s, r);
    return `${rows.length}일치 식단을 넣었어요`;
  });
}

/** 급식 사진: 아이가 나오지 않은 사진만(확인 체크). 위치정보는 지운다. */
export async function mealPhotoAction(fd: FormData) {
  await run(fd, async (s, v) => {
    if (fd.get("noKids") !== "1") throw new RuleError("아이가 나오지 않은 급식 사진인지 확인해 주세요");
    const f = fd.get("photo");
    if (!(f instanceof File) || !f.size) throw new RuleError("사진을 골라 주세요");
    const clean = await cleanPhoto(f.name || "meal.jpg", new Uint8Array(await f.arrayBuffer()));
    const store = new BlobPhotoStore("meals");
    const key = await store.put("meal", clean.format, clean.data);
    const old = await setMealPhoto(v.db, s, String(fd.get("d") ?? ""), key);
    if (old) await store.delete(old).catch(() => {});
    return "급식 사진을 올렸어요";
  });
}

/** 엑셀 한꺼번에 올리기: 틀린 줄이 있으면 아무것도 저장하지 않고 목록으로 돌려준다 */
export type ImportState = { ok?: string; errors?: string[] } | null;
export async function importCalendarAction(_: ImportState, fd: FormData): Promise<ImportState> {
  const v = await requireViewer();
  const s = scopeOf(v);
  const f = fd.get("file");
  if (!(f instanceof File) || !f.size) return { errors: ["올릴 엑셀 파일을 골라 주세요."] };
  if (f.size > 2 * 1024 * 1024) return { errors: ["엑셀 파일은 2MB까지 올릴 수 있어요."] };
  if (!/\.xlsx$/i.test(f.name)) return { errors: ["내려받은 양식(.xlsx)으로 올려 주세요. .xls나 .csv는 엑셀에서 '다른 이름으로 저장 → Excel 통합 문서(.xlsx)'로 바꿔 주세요."] };
  try {
    const parsed = await parseWorkbook(Buffer.from(await f.arrayBuffer()), v.classes);
    const r = await importCalendar(v.db, s, parsed);
    if (!r.ok) return { errors: r.more ? [...r.errors, `그 밖에 ${r.more}건이 더 있어요.`] : r.errors };
    revalidatePath("/calendar");
    revalidatePath("/");
    return { ok: r.msg };
  } catch (e) {
    if (e instanceof RuleError) return { errors: [e.message] };
    throw e;
  }
}
