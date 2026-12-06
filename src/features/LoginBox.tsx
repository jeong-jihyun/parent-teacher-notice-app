/** 로그인 칸(일반 로그인 화면과 기관 전용 입구가 함께 쓴다) */
import Link from "next/link";
import { signIn, enabledProviders } from "@/auth";
import { passwordLogin } from "@/app/login/actions";
import s from "@/app/login/login.module.css";

export function LoginBox({ next, err, failed }: { next: string; err?: string | null; failed?: boolean }) {
  const list = enabledProviders();
  return (
    <>
      {err ? <p className={s.err}>{err}</p> : failed ? <p className={s.err}>로그인하지 못했어요. 잠시 뒤 다시 시도해 주세요.</p> : null}
      <form action={passwordLogin} className={s.mailForm}>
        <input type="hidden" name="next" value={next} />
        <input className={s.input} name="email" type="email" autoComplete="email" placeholder="메일 주소" required />
        <input className={s.input} name="password" type="password" autoComplete="current-password" placeholder="비밀번호" required />
        <button className={`${s.btn} ${s.mail}`} type="submit">메일로 로그인</button>
        <p className={s.links}>
          <Link href="/signup">메일로 가입하기</Link> · <Link href="/reset">비밀번호 찾기</Link>
        </p>
      </form>
      {list.length > 0 && <p className={s.or}>또는</p>}
      <div className={s.btns}>
        {list.map((p) => (
          <form
            key={p.id}
            action={async () => {
              "use server";
              await signIn(p.id, { redirectTo: next });
            }}
          >
            <button className={`${s.btn} ${s[p.id]}`} type="submit">{p.name}로 시작하기</button>
          </form>
        ))}
      </div>
    </>
  );
}
