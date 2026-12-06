import Link from "next/link";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { Logo } from "@/ui/Logo";
import { signupFinish, signupSendCode } from "../login/actions";
import s from "../login/login.module.css";

export const metadata = { title: "메일로 가입 · 다정한 알림장" };

async function Body({ searchParams }: { searchParams: PageProps<"/signup">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const err = typeof sp.err === "string" ? sp.err : null;
  const email = (await cookies()).get("signup_email")?.value;
  if (sp.step === "code" && email) {
    return (
      <>
        <p className={s.steps}>2단계 / 2 · 인증번호와 비밀번호</p>
        <p className={s.ok}>{email} 로 인증번호를 보냈어요. 10분 안에 넣어 주세요.</p>
        {err && <p className={s.err}>{err}</p>}
        <form action={signupFinish} className={s.mailForm}>
          <input className={s.input} name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="인증번호 6자리" required />
          <input className={s.input} name="password" type="password" autoComplete="new-password" placeholder="비밀번호 (영문+숫자 8자 이상)" minLength={8} required />
          <input className={s.input} name="password2" type="password" autoComplete="new-password" placeholder="비밀번호 한 번 더" minLength={8} required />
          <button className={`${s.btn} ${s.mail}`} type="submit">가입하고 시작하기</button>
          <p className={s.links}><Link href="/signup">메일을 다시 받기</Link></p>
        </form>
      </>
    );
  }
  return (
    <>
      <p className={s.steps}>1단계 / 2 · 메일 확인</p>
      {err && <p className={s.err}>{err}</p>}
      <form action={signupSendCode} className={s.mailForm}>
        <input className={s.input} name="name" autoComplete="name" placeholder="이름 (예: 박서연)" maxLength={20} required />
        <input className={s.input} name="email" type="email" autoComplete="email" placeholder="메일 주소" required />
        <button className={`${s.btn} ${s.mail}`} type="submit">인증번호 받기</button>
        <p className={s.links}>이미 가입했나요? <Link href="/login">로그인</Link></p>
      </form>
    </>
  );
}

export default function SignupPage(props: PageProps<"/signup">) {
  return (
    <main className={s.wrap}>
      <section className={s.card}>
        <Logo />
        <h1 className={s.title}>메일로 가입하기</h1>
        <p className={s.sub}>기관에 등록된 메일로 가입하면 선생님·보호자 자리에 바로 연결돼요.</p>
        <Suspense fallback={<div style={{ height: 220 }} />}>
          <Body searchParams={props.searchParams} />
        </Suspense>
      </section>
    </main>
  );
}
