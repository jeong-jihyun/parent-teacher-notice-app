import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { getDb } from "@/db";
import { KIND_LABEL } from "@/server/orgs";
import { orgBySlug, publicNotices } from "@/server/org-slug";
import { getUser } from "@/server/viewer";
import { relTime } from "@/lib/format";
import g from "./guest.module.css";

/** 기관 전용 입구 홈(비회원). 로그인한 사람은 바로 그 기관 화면으로. */
async function Body({ params, searchParams }: PageProps<"/[org]">) {
  await connection();
  const { org: slug } = await params;
  const sp = await searchParams;
  const db = getDb();
  const org = await orgBySlug(db, slug);
  if (!org) notFound();
  const err = typeof sp.err === "string" ? sp.err : null;
  if (!err && (await getUser())) redirect(`/${org.slug}/enter`);
  const news = await publicNotices(db, org.id, 3);
  return (
    <>
      <section className={g.hero}>
        <p className={g.kind}>{KIND_LABEL[org.kind]}</p>
        <h1 className={g.name}>{org.name}</h1>
        <p className={g.sub}>원장님·선생님·학부모님이 함께 쓰는 알림장이에요.</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/illust/teacher.png" alt="" />
      </section>
      {err && <p className={g.err} role="alert">{err}</p>}
      <section className={g.card}>
        <h2 className={g.h2}>📣 공지</h2>
        {!news.length && <p className={g.muted}>아직 공개된 공지가 없어요.</p>}
        <ul className={g.list}>
          {news.map((n) => (
            <li key={n.id}><Link className={g.link} href={`/${org.slug}/notices/${n.id}`}><b>{n.important ? "📌 " : ""}{n.title}</b><small>{relTime(n.createdAt)}</small></Link></li>
          ))}
        </ul>
        {news.length > 0 && <Link className={g.link} href={`/${org.slug}/notices`} style={{ textAlign: "center" }}>공지 모두 보기 →</Link>}
      </section>
      <section className={g.card}>
        <h2 className={g.h2}>🔐 우리 아이 알림장 보기</h2>
        <p className={g.muted}>알림장·일정·앨범은 로그인한 선생님과 학부모님만 볼 수 있어요.</p>
        <Link className={g.btn} href={`/${org.slug}/login`}>로그인</Link>
      </section>
    </>
  );
}

export default function OrgHome(props: PageProps<"/[org]">) {
  return (
    <div className={g.page}>
      <Suspense fallback={<div style={{ minHeight: 400 }} />}>
        <Body {...props} />
      </Suspense>
    </div>
  );
}
