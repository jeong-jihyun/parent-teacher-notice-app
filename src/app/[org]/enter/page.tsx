import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { getDb } from "@/db";
import { getMembership } from "@/server/orgs";
import { orgBySlug, pickContext } from "@/server/org-slug";
import { getUser } from "@/server/viewer";
import { AutoEnter } from "./AutoEnter";

async function Body({ params }: { params: PageProps<"/[org]/enter">["params"] }) {
  await connection();
  const db = getDb();
  const org = await orgBySlug(db, (await params).org);
  if (!org) notFound();
  const u = await getUser();
  if (!u) redirect(`/${org.slug}/login`);
  const m = await getMembership(db, u.id);
  if (!pickContext(m, org.id)) {
    const msg = m.isOperator ? "최고관리자 계정이에요. 이 기관은 관리 페이지에서 ‘관리하기’로 들어가세요." : `${org.name}에 연결된 계정이 아니에요. 기관에 등록한 메일 계정으로 로그인하거나, 받은 초대 코드를 넣어 주세요.`;
    redirect(`/${org.slug}?err=${encodeURIComponent(msg)}`);
  }
  return <AutoEnter slug={org.slug!} name={org.name} />;
}

export default function Enter({ params }: PageProps<"/[org]/enter">) {
  return <Suspense fallback={<p style={{ padding: 24, textAlign: "center" }}>들어가는 중…</p>}><Body params={params} /></Suspense>;
}
