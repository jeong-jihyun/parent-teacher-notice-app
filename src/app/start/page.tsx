import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import type { OrgKind } from "@/db/schema";
import { applyOrg, getMembership, KIND_LABEL, redeemInvite } from "@/server/orgs";
import { contextsOf, getUser } from "@/server/viewer";
import { logout } from "@/app/actions";
import { flash, run } from "@/server/form";
import { Logo } from "@/ui/Logo";
import { OperatorPanel } from "@/features/OperatorPanel";
import { OperatorVerify } from "@/features/OperatorVerify";
import p from "@/ui/panel.module.css";

export const metadata = { title: "시작하기 · 다정한 알림장" };

async function redeem(formData: FormData) {
  "use server";
  const u = await getUser();
  if (!u) redirect("/login");
  await run("/start", async () => {
    const r = await redeemInvite(getDb(), u.id, String(formData.get("code") ?? ""), String(formData.get("name") ?? ""));
    revalidatePath("/", "layout");
    return r.kind === "teacher" ? `${r.orgName}에 선생님으로 들어왔어요. 관리자가 반을 배정하면 알림장을 쓸 수 있어요.` : `${r.orgName} 보호자로 연결됐어요.`;
  });
}

async function apply(formData: FormData) {
  "use server";
  const u = await getUser();
  if (!u) redirect("/login");
  await run("/start", async () => {
    await applyOrg(getDb(), u.id, String(formData.get("orgName") ?? ""), String(formData.get("kind")) as OrgKind);
    return "기관 등록을 신청했어요. 운영자가 승인하면 관리자 화면이 열려요.";
  });
}

async function Body({ searchParams }: { searchParams: PageProps<"/start">["searchParams"] }) {
  const u = await getUser();
  if (!u) redirect("/login?next=/start");
  const m = await getMembership(getDb(), u.id);
  const ctxs = contextsOf(m);
  const sp = await searchParams;
  const { ok, err } = flash(sp);
  return (
    <>
      <div className={p.head}>
        <Logo />
        {ctxs.length > 0 && <Link className={p.back} href="/">앱으로 가기 →</Link>}
      </div>
      <div className={p.head}>
        <h1 className={p.h1}>{u.name}님, 반가워요</h1>
        <form action={logout}><button className={`${p.btn} ${p.small} ${p.ghost}`}>로그아웃 · 다른 계정으로</button></form>
      </div>
      <p className={p.muted}>로그인한 계정: {u.email ?? "이메일 정보 없음(카카오 로그인은 이메일을 받지 않아요)"}</p>
      {ok && <p className={p.msg}>{ok}</p>}
      {err && <p className={p.err}>{err}</p>}
      {!m.isOperator && (ctxs.length === 0 || sp.verify === "1") && <OperatorVerify open={sp.verify === "1"} />}
      {m.isOperator && (
        <>
          <h2 className={p.h2} style={{ marginTop: 8 }}>최고관리자 메뉴</h2>
          <p className={p.muted}>순서: 기관을 승인하거나 직접 등록 → ‘관리하기’ → 반 만들기 → 선생님·원아·보호자 등록 → 알림장 쓰기</p>
          <OperatorPanel backTo="/start" />
          <h2 className={p.h2} style={{ marginTop: 8 }}>다른 기관에 초대받았다면</h2>
        </>
      )}

      <div className={p.grid}>
        <section className={p.card}>
          <h2 className={p.h2}>초대 코드가 있어요</h2>
          <p className={p.muted}>선생님은 기관 관리자에게, 보호자는 선생님이나 기관에서 받은 8자리 코드를 넣어 주세요.</p>
          <form action={redeem} className={p.grid} style={{ gridTemplateColumns: "1fr" }}>
            <input className={`${p.input} ${p.code}`} name="code" placeholder="ABCD2345" maxLength={12} autoComplete="off" required />
            <input className={p.input} name="name" placeholder="선생님 코드일 때만: 화면에 보일 이름 (예: 박서연)" maxLength={20} />
            <button className={p.btn} type="submit">코드 넣기</button>
          </form>
        </section>

        {!m.isOperator && <section className={p.card}>
          <h2 className={p.h2}>우리 기관을 등록할래요</h2>
          <p className={p.muted}>원장·교장 등 기관 대표가 신청해 주세요. 운영자가 확인한 뒤 승인하면 반을 만들고 선생님·보호자를 초대할 수 있어요.</p>
          <form action={apply} className={p.grid} style={{ gridTemplateColumns: "1fr" }}>
            <input className={p.input} name="orgName" placeholder="기관 이름 (예: 햇살어린이집)" minLength={2} maxLength={40} required />
            <select className={p.select} name="kind" defaultValue="daycare">
              {Object.entries(KIND_LABEL).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
            <button className={p.btn} type="submit">등록 신청</button>
          </form>
          {m.pending.length > 0 && (
            <ul className={p.list}>
              {m.pending.map((o) => (
                <li key={o.orgId}>
                  <span className={p.grow}>{o.orgName}</span>
                  <span className={`${p.tag} ${o.status === "pending" ? p.tagWarn : p.tagOff}`}>{o.status === "pending" ? "승인 대기" : "반려됨"}</span>
                </li>
              ))}
            </ul>
          )}
        </section>}
      </div>
    </>
  );
}

export default function StartPage(props: PageProps<"/start">) {
  return (
    <main className={p.page}>
      <div className={p.inner}>
        <Suspense>
          <Body searchParams={props.searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
