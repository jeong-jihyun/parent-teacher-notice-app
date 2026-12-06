import { Suspense } from "react";
import { connection } from "next/server";
import { signIn, enabledProviders } from "@/auth";
import { Logo } from "@/ui/Logo";
import s from "./login.module.css";

export const metadata = { title: "로그인 · 다정한 알림장" };

async function Buttons({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const next = typeof sp.next === "string" && sp.next.startsWith("/") ? sp.next : "/start";
  const list = enabledProviders();
  return (
    <>
      {sp.error ? <p className={s.err}>로그인하지 못했어요. 잠시 뒤 다시 시도해 주세요.</p> : null}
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
        {list.length === 0 ? <p className={s.err}>로그인 설정이 아직 끝나지 않았어요.</p> : null}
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
        <Suspense fallback={<div style={{ height: 170 }} />}>
          <Buttons searchParams={props.searchParams} />
        </Suspense>
        <p className={s.note}>처음 로그인하면 초대 코드를 넣거나 기관 등록을 신청하게 돼요.</p>
      </section>
    </main>
  );
}
