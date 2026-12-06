import Link from "next/link";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { Logo } from "@/ui/Logo";
import { resetFinish, resetSendCode } from "../login/actions";
import s from "../login/login.module.css";

export const metadata = { title: "비밀번호 찾기 · 다정한 알림장" };

async function Body({ searchParams }: { searchParams: PageProps<"/reset">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const err = typeof sp.err === "string" ? sp.err : null;
  const email = (await cookies()).get("reset_email")?.value;
  if (sp.step === "code" && email) {
    return (
      <>
        <p className={s.steps}>2단계 / 2 · 인증번호와 새 비밀번호</p>
        <p className={s.ok}>가입한 메일이라면 {email} 로 인증번호가 갔어요. 10분 안에 넣어 주세요.</p>
        {err && <p className={s.err}>{err}</p>}
        <form action={resetFinish} className={s.mailForm}>
          <input className={s.input} name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="인증번호 6자리" required />
          <input className={s.input} name="password" type="password" autoComplete="new-password" placeholder="새 비밀번호 (영문+숫자 8자 이상)" minLength={8} required />
          <input className={s.input} name="password2" type="password" autoComplete="new-password" placeholder="비밀번호 한 번 더" minLength={8} required />
          <button className={`${s.btn} ${s.mail}`} type="submit">새 비밀번호로 로그인</button>
          <p className={s.links}><Link href="/reset">메일을 다시 받기</Link></p>
        </form>
      </>
    );
  }
  return (
    <>
      <p className={s.steps}>1단계 / 2 · 메일 확인</p>
      {err && <p className={s.err}>{err}</p>}
      <form action={resetSendCode} className={s.mailForm}>
        <input className={s.input} name="email" type="email" autoComplete="email" placeholder="메일 주소" required />
        <button className={`${s.btn} ${s.mail}`} type="submit">인증번호 받기</button>
        <p className={s.links}><Link href="/login">로그인으로 돌아가기</Link></p>
      </form>
    </>
  );
}

export default function ResetPage(props: PageProps<"/reset">) {
  return (
    <main className={s.wrap}>
      <section className={s.card}>
        <Logo />
        <h1 className={s.title}>비밀번호 다시 정하기</h1>
        <p className={s.sub}>가입한 메일로 인증번호를 받아 새 비밀번호를 정해요.</p>
        <Suspense fallback={<div style={{ height: 220 }} />}>
          <Body searchParams={props.searchParams} />
        </Suspense>
      </section>
    </main>
  );
}
