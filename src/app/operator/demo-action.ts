"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { makeDemoAccounts } from "@/server/demo";
import { RuleError } from "@/server/orgs";
import { getUser } from "@/server/viewer";

export type DemoState = { rows?: { role: string; email: string; password: string }[]; error?: string } | null;

export async function makeDemoAction(): Promise<DemoState> {
  const u = await getUser();
  if (!u) return { error: "로그인이 필요해요" };
  try {
    const rows = await makeDemoAccounts(getDb(), u.id);
    revalidatePath("/", "layout");
    return { rows };
  } catch (e) {
    if (e instanceof RuleError) return { error: e.message };
    throw e;
  }
}
