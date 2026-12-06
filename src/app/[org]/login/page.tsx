import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { getDb } from "@/db";
import { LoginBox } from "@/features/LoginBox";
import { orgBySlug } from "@/server/org-slug";
import { getUser } from "@/server/viewer";
import g from "../guest.module.css";

async function Body({ params, searchParams }: PageProps<"/[org]/login">) {
  await connection();
  const org = await orgBySlug(getDb(), (await params).org);
  if (!org) notFound();
  const sp = await searchParams;
  if (await getUser()) redirect(`/${org.slug}/enter`);
  return (
    <section className={g.card}>
      <h1 className={g.h2}>{org.name} 로그인</h1>
      <p className={g.muted}>원장님·선생님·학부모님 모두 기관에 등록한 계정으로 로그인하세요. 로그인하면 {org.name} 화면으로 바로 들어가요.</p>
      <LoginBox next={`/${org.slug}/enter`} err={typeof sp.err === "string" ? sp.err : null} failed={!!sp.error} />
    </section>
  );
}

export default function Page(props: PageProps<"/[org]/login">) {
  return <div className={g.page}><Suspense fallback={<div style={{ minHeight: 360 }} />}><Body {...props} /></Suspense></div>;
}
