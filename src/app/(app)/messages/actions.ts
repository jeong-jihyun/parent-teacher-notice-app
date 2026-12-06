"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { sendDm } from "@/server/dm";
import { RuleError } from "@/server/orgs";
import { dmScopeOf, requireViewer } from "@/server/viewer";

export async function sendDmAction(fd: FormData) {
  const v = await requireViewer();
  const childId = Number(fd.get("childId"));
  try {
    await sendDm(v.db, dmScopeOf(v), childId, String(fd.get("body") ?? ""));
  } catch (e) {
    if (e instanceof RuleError) redirect(`/messages/${childId}?err=${encodeURIComponent(e.message)}`);
    throw e;
  }
  revalidatePath("/messages");
  redirect(`/messages/${childId}#end`);
}
