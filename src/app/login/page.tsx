import { Suspense } from "react";
import { connection } from "next/server";
import { signIn, enabledProviders } from "@/auth";
import Link from "next/link";
import { Logo } from "@/ui/Logo";
import { passwordLogin } from "./actions";
import s from "./login.module.css";

export const metadata = { title: "로그인 · 다정한 알림장" };

async function Buttons({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const next = typeof sp.next === "string" && sp.next.startsWith("/") ? sp.next : "/start";
  const list = enabledProviders();
  return (
    <>
      {typeof sp.err === "string" ? <p className={s.err}>{sp.err}</p> : sp.error ? <p className={s.err}>로그인하지 못했어요. 잠시 뒤 다시 시도해 주세요.</p> : null}
      <form action={passwordLogin} className={s.mailForm}>
        <input type="hidden" name="next" value={next} />
        <input className={s.input} name="email" type="email" autoComplete="email" placeholder="메일 주소" required />
        <input className={s.input} name="password" type="password" autoComplete="current-password" placeholder="비밀번호" required />
        <button className={`${s.btn} ${s.mail}`} type="submit">메일로 로그인</button>
        <p className={s.links}>
          <Link href="/signup">메일로 가입하기</Link> · <Link href="/reset">비밀번호 찾기</Link>
        </p>
      </form>
      <p className={s.or}>또는</p>
      <div className={s.btns}>
        {list.map((p) => (
          <form
            key={p.id}
            action={async () => {
              "use server";
              await signIn(p.id, { redirectTo: next });
            }}
          >
            <button className={`${s.btn} ${s[p.id]}`} type="submit">
              {p.name}로 시작하기
            </button>
          </form>
        ))}
        
      </div>
    </>
  );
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
