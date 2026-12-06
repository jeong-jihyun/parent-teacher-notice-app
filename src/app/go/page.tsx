import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getDb } from "@/db";
import { getMembership } from "@/server/orgs";
import { getUser } from "@/server/viewer";

/** 로그인 직후 갈 곳: 최고관리자는 관리 페이지, 나머지는 앱 홈 */
async function Go(): Promise<null> {
  const u = await getUser();
  if (!u) redirect("/login");
  const m = await getMembership(getDb(), u.id);
  redirect(m.isOperator ? "/operator" : "/");
}

export default function Page() {
  return <Suspense fallback={<p style={{ padding: 24, textAlign: "center" }}>들어가는 중…</p>}><Go /></Suspense>;
}
