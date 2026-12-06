"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { NoticeError, openByToken, publish } from "@/engine";
import { demo, DEMO_CLASS, DEMO_TEACHER, me } from "@/lib/demo";
import { getRole } from "@/lib/role";

export async function setRole(formData: FormData) {
  const role = formData.get("role") === "teacher" ? "teacher" : "parent";
  (await cookies()).set("demo_role", role, { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 30 });
  revalidatePath("/", "layout");
}

/** 보호자 '확인했어요' — 처음 누른 시각만 기록(엔진 규칙). */
export async function markRead(formData: FormData) {
  const noticeId = Number(formData.get("noticeId"));
  const { repo } = await demo();
  const mine = await me();
  const d = (await repo.deliveriesForNotice(noticeId)).find((x) => x.guardianId === mine.id);
  if (d) await openByToken(repo, d.token);
  revalidatePath("/", "layout");
}

export type PublishState = { error?: string; blocked?: string[] } | null;

export async function publishNotice(_prev: PublishState, formData: FormData): Promise<PublishState> {
  if ((await getRole()) !== "teacher") return { error: "선생님만 알림장을 쓸 수 있어요." };
  const files = formData.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0).slice(0, 3);
  const { repo, photos } = await demo();
  let noticeId: number;
  try {
    const r = await publish(repo, photos, {
      className: DEMO_CLASS,
      author: `${DEMO_CLASS} 담임 ${DEMO_TEACHER} 선생님`,
      title: String(formData.get("title") ?? ""),
      body: String(formData.get("body") ?? ""),
      items: String(formData.get("items") ?? ""),
      important: formData.get("important") === "1",
      photos: await Promise.all(files.map(async (f) => ({ name: f.name, data: new Uint8Array(await f.arrayBuffer()) }))),
      kidsInPhotos: formData.getAll("kids").map(String),
      sender: null, // 실제 발송 없음
    });
    noticeId = r.noticeId;
  } catch (e) {
    if (e instanceof NoticeError) {
      return { error: e.message, blocked: (e.details?.blockedChildren as string[] | undefined) ?? undefined };
    }
    throw e;
  }
  revalidatePath("/", "layout");
  redirect(`/notices/${noticeId}`);
}
