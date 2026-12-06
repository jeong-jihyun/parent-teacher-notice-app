"use client";

/** 최고관리자: 테스트 계정 만들기(비밀번호는 이 화면에 한 번만 보임) */
import { useActionState } from "react";
import { makeDemoAction, type DemoState } from "@/app/operator/demo-action";
import p from "@/ui/panel.module.css";

export function DemoAccounts() {
  const [state, action, pending] = useActionState<DemoState, FormData>(makeDemoAction, null);
  return (
    <section className={p.card} style={{ gridColumn: "1 / -1" }}>
      <h2 className={p.h2}>🧪 테스트 계정(로그인해서 직접 확인)</h2>
      <p className={p.muted}>테스트용 기관 ‘체험어린이집’에 원장·선생님·학부모 계정을 만들어요. 메일 인증 없이 아래 메일과 비밀번호로 바로 로그인할 수 있어요. 다시 누르면 비밀번호만 새로 바뀝니다.</p>
      <form action={action}>
        <button className={p.btn} disabled={pending}>{pending ? "만드는 중…" : state?.rows ? "비밀번호 새로 만들기" : "테스트 계정 만들기"}</button>
      </form>
      {state?.error && <p className={p.muted} style={{ color: "var(--danger)" }}>{state.error}</p>}
      {state?.rows && (
        <>
          <ul className={p.list}>
            {state.rows.map((r) => (
              <li key={r.email} style={{ display: "grid", gap: 2 }}>
                <b>{r.role}</b>
                <span>메일: <code>{r.email}</code></span>
                <span>비밀번호: <code style={{ userSelect: "all" }}>{r.password}</code></span>
              </li>
            ))}
          </ul>
          <p className={p.muted}>이 화면을 벗어나면 비밀번호는 다시 볼 수 없어요. 로그아웃한 뒤 로그인 화면의 <b>메일로 로그인</b>에 넣으세요. 다른 휴대폰이나 시크릿 창에서 로그인하면 최고관리자와 동시에 볼 수 있어요.</p>
        </>
      )}
    </section>
  );
}
