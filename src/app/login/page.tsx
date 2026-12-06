import { Suspense } from "react";
import { connection } from "next/server";
import { Logo } from "@/ui/Logo";
import { LoginBox } from "@/features/LoginBox";
import s from "./login.module.css";

export const metadata = { title: "로그인 · 다정한 알림장" };

async function Buttons({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const next = typeof sp.next === "string" && sp.next.startsWith("/") && !sp.next.startsWith("//") ? sp.next : "/go";
  return <LoginBox next={next} err={typeof sp.err === "string" ? sp.err : null} failed={!!sp.error} />;
}

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <main className={s.wrap}>
      <section className={s.card}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className={s.hero} src="/illust/teacher.png" alt="" />
        <Logo />
        <h1 className={s.title}>아이의 하루를 함께해요</h1>
        <p className={s.sub}>선생님과 보호자가 쓰는 알림장이에요.<br />평소 쓰는 계정으로 바로 시작할 수 있어요.</p>
        <Suspense fallback={<div style={{ height: 360 }} />}>
          <Buttons searchParams={props.searchParams} />
        </Suspense>
        <p className={s.note}>처음 로그인하면 초대 코드를 넣거나 기관 등록을 신청하게 돼요.</p>
      </section>
    </main>
  );
}
