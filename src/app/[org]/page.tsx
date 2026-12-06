import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { connection } from "next/server";
import { getDb } from "@/db";
import { LoginBox } from "@/features/LoginBox";
import { KIND_LABEL } from "@/server/orgs";
import { orgBySlug } from "@/server/org-slug";
import { getUser } from "@/server/viewer";
import { logout } from "@/app/actions";
import { Logo } from "@/ui/Logo";
import s from "@/app/login/login.module.css";

/** 기관 전용 입구: /haessal */
async function Body({ params, searchParams }: PageProps<"/[org]">) {
  await connection();
  const { org: slug } = await params;
  const sp = await searchParams;
  const org = await orgBySlug(getDb(), slug);
  if (!org) notFound();
  const u = await getUser();
  const err = typeof sp.err === "string" ? sp.err : null;
  return (
    <>
      <p className={s.orgKind}>{KIND_LABEL[org.kind]} 전용 입구</p>
      <h1 className={s.title}>{org.name}</h1>
      <p className={s.sub}>원장님·선생님·학부모님 모두 이곳에서 로그인하면<br />{org.name} 화면으로 바로 들어가요.</p>
      {u ? (
        <>
          {err && <p className={s.err}>{err}</p>}
          <Link href={`/${org.slug}/enter`} className={`${s.btn} ${s.mail}`} style={{ display: "grid", placeItems: "center", textDecoration: "none" }}>
            {org.name} 들어가기
          </Link>
          <p className={s.links}>{u.email ?? u.name}(으)로 로그인되어 있어요.</p>
          <form action={logout}><button className={s.linkBtn} type="submit">다른 계정으로 로그인</button></form>
        </>
      ) : (
        <LoginBox next={`/${org.slug}/enter`} err={err} failed={!!sp.error} />
      )}
    </>
  );
}

export default function OrgEntrance(props: PageProps<"/[org]">) {
  return (
    <main className={s.wrap}>
      <section className={s.card}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className={s.hero} src="/illust/teacher.png" alt="" />
        <Logo />
        <Suspense fallback={<div style={{ height: 420 }} />}>
          <Body {...props} />
        </Suspense>
        <p className={s.note}>다른 기관도 쓰시나요? <Link href="/login">일반 로그인</Link>에서도 같은 계정으로 들어갈 수 있어요.</p>
      </section>
    </main>
  );
}
