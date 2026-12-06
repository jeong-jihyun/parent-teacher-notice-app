import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { getDb } from "@/db";
import { orgBySlug, publicNotices } from "@/server/org-slug";
import { relTime } from "@/lib/format";
import g from "../guest.module.css";

async function Body({ params }: { params: PageProps<"/[org]/notices">["params"] }) {
  await connection();
  const db = getDb();
  const org = await orgBySlug(db, (await params).org);
  if (!org) notFound();
  const list = await publicNotices(db, org.id);
  return (
    <section className={g.card}>
      <h1 className={g.h2}>📣 {org.name} 공지</h1>
      {!list.length && <p className={g.muted}>아직 공개된 공지가 없어요.</p>}
      <ul className={g.list}>
        {list.map((n) => (
          <li key={n.id}><Link className={g.link} href={`/${org.slug}/notices/${n.id}`}><b>{n.important ? "📌 " : ""}{n.title}</b><small>{relTime(n.createdAt)}</small></Link></li>
        ))}
      </ul>
    </section>
  );
}

export default function Page({ params }: PageProps<"/[org]/notices">) {
  return <div className={g.page}><Suspense fallback={<div style={{ minHeight: 300 }} />}><Body params={params} /></Suspense></div>;
}
