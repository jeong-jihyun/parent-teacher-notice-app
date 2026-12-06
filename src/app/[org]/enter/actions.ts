"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { getMembership } from "@/server/orgs";
import { orgBySlug, pickContext } from "@/server/org-slug";
import { CTX_COOKIE, getUser } from "@/server/viewer";

/** 전용 입구로 로그인한 뒤: 그 기관 자리로 바꾸고 앱 홈으로 */
export async function enterOrg(slug: string) {
  const db = getDb();
  const org = await orgBySlug(db, slug);
  if (!org) redirect("/");
  const u = await getUser();
  if (!u) redirect(`/${org.slug}/login`);
  const want = pickContext(await getMembership(db, u.id), org.id);
  if (!want) redirect(`/${org.slug}`);
  (await cookies()).set(CTX_COOKIE, want, { path: "/", sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 180 });
  redirect("/");
}
