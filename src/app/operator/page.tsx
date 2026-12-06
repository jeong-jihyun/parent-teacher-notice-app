import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { assertOperator, decideOrg, KIND_LABEL, listOrgsForOperator, RuleError } from "@/server/orgs";
import { getUser } from "@/server/viewer";
import { flash, run } from "@/server/form";
import { Logo } from "@/ui/Logo";
import p from "@/ui/panel.module.css";

export const metadata = { title: "운영자 · 다정한 알림장" };

async function decide(formData: FormData) {
  "use server";
  const u = await getUser();
  if (!u) redirect("/login");
  const approve = formData.get("approve") === "1";
  await run("/operator", async () => {
    await decideOrg(getDb(), u.id, Number(formData.get("orgId")), approve);
    return approve ? "승인했어요" : "반려했어요";
  });
}

const STATUS: Record<string, string> = { pending: "승인 대기", active: "이용 중", rejected: "반려", suspended: "정지" };

async function Body({ searchParams }: { searchParams: PageProps<"/operator">["searchParams"] }) {
  const u = await getUser();
  if (!u) redirect("/login?next=/operator");
  const db = getDb();
  try {
    await assertOperator(db, u.id);
  } catch (e) {
    if (e instanceof RuleError) return <p className={p.err}>운영자만 볼 수 있는 화면이에요.</p>;
    throw e;
  }
  const orgs = await listOrgsForOperator(db);
  const { ok, err } = flash(await searchParams);
  const pending = orgs.filter((o) => o.status === "pending");
  const others = orgs.filter((o) => o.status !== "pending");
  return (
    <>
      {ok && <p className={p.msg}>{ok}</p>}
      {err && <p className={p.err}>{err}</p>}
      <section className={p.card}>
        <h2 className={p.h2}>승인 대기 {pending.length}건</h2>
        {pending.length === 0 && <p className={p.muted}>새 신청이 없어요.</p>}
        <ul className={p.list}>
          {pending.map((o) => (
            <li key={o.id}>
              <span className={p.grow}>
                {o.name} <span className={p.tag}>{KIND_LABEL[o.kind]}</span>
                <br />
                <span className={p.muted}>신청: {o.requester ?? "이름 없음"} · {o.email ?? ""}</span>
              </span>
              <form action={decide} className={p.row}>
                <input type="hidden" name="orgId" value={o.id} />
                <button className={`${p.btn} ${p.small}`} name="approve" value="1">승인</button>
                <button className={`${p.btn} ${p.small} ${p.danger}`} name="approve" value="0">반려</button>
              </form>
            </li>
          ))}
        </ul>
      </section>
      <section className={p.card}>
        <h2 className={p.h2}>전체 기관</h2>
        <ul className={p.list}>
          {others.map((o) => (
            <li key={o.id}>
              <span className={p.grow}>{o.name}</span>
              <span className={p.tag}>{KIND_LABEL[o.kind]}</span>
              <span className={`${p.tag} ${o.status === "active" ? "" : p.tagOff}`}>{STATUS[o.status]}</span>
            </li>
          ))}
          {others.length === 0 && <li className={p.muted}>아직 없어요.</li>}
        </ul>
      </section>
    </>
  );
}

export default function OperatorPage(props: PageProps<"/operator">) {
  return (
    <main className={p.page}>
      <div className={p.inner}>
        <div className={p.head}>
          <Logo />
          <Link className={p.back} href="/start">← 시작 화면</Link>
        </div>
        <h1 className={p.h1}>운영자 · 기관 승인</h1>
        <Suspense>
          <Body searchParams={props.searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
