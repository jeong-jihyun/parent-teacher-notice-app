import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { getDb } from "@/db";
import { orgBySlug, publicNotice } from "@/server/org-slug";
import { longDate } from "@/lib/format";
import g from "../../guest.module.css";

async function Body({ params }: { params: PageProps<"/[org]/notices/[id]">["params"] }) {
  await connection();
  const { org: slug, id } = await params;
  const db = getDb();
  const org = await orgBySlug(db, slug);
  const n = org && Number.isInteger(Number(id)) ? await publicNotice(db, org.id, Number(id)) : null;
  if (!org || !n) notFound();
  return (
    <article className={g.card}>
      <Link href={`/${org.slug}/notices`} className={g.muted}>← 공지 목록</Link>
      <h1 className={g.h2} style={{ fontSize: 20 }}>{n.title}</h1>
      <p className={g.muted}>{org.name} · {longDate(n.createdAt)}</p>
      <p className={g.body}>{n.body}</p>
      {n.items && <p className={g.muted}>준비물: {n.items}</p>}
    </article>
  );
}

export default function Page({ params }: PageProps<"/[org]/notices/[id]">) {
  return <div className={g.page}><Suspense fallback={<div style={{ minHeight: 300 }} />}><Body params={params} /></Suspense></div>;
}
