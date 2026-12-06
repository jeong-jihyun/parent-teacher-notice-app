"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cleanPhoto } from "@/engine";
import { addEvent, deleteEvent, parseMealPaste, saveMeal, setMealPhoto, type Scope } from "@/server/calendar";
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
      kind: fd.get("holiday") === "1" ? "holiday" : "event",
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
