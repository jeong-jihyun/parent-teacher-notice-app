import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { getMembership } from "@/server/orgs";
import { getUser } from "@/server/viewer";
import { flash } from "@/server/form";
import { OperatorPanel } from "@/features/OperatorPanel";
import { Logo } from "@/ui/Logo";
import p from "@/ui/panel.module.css";

export const metadata = { title: "최고관리자 · 다정한 알림장" };

async function Body({ searchParams }: { searchParams: PageProps<"/operator">["searchParams"] }) {
  const u = await getUser();
  if (!u) redirect("/login?next=/operator");
  const m = await getMembership(getDb(), u.id);
  if (!m.isOperator) return <p className={p.err}>최고관리자만 볼 수 있는 화면이에요.</p>;
  const { ok, err } = flash(await searchParams);
  return (
    <>
      {ok && <p className={p.msg} role="status">{ok}</p>}
      {err && <p className={p.err} role="alert">{err}</p>}
      <OperatorPanel backTo="/operator" />
    </>
  );
}

export default function OperatorPage(props: PageProps<"/operator">) {
  return (
    <main className={p.page}>
      <div className={p.inner}>
        <div className={p.head}>
          <Logo />
          <Link className={p.back} href="/">앱으로 가기 →</Link>
        </div>
        <h1 className={p.h1}>최고관리자</h1>
        <Suspense>
          <Body searchParams={props.searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
