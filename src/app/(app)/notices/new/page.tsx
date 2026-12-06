import Link from "next/link";
import { Suspense } from "react";
import { ComposeForm } from "@/features/ComposeForm";
import { requireViewer, repoFor } from "@/server/viewer";
import { TopBar } from "@/ui";
import s from "../../screens.module.css";

async function Compose({ searchParams }: { searchParams: PageProps<"/notices/new">["searchParams"] }) {
  const v = await requireViewer();
  const mine = v.classes.filter((c) => v.writable.includes(c.id));
  if (v.ctx.kind === "guardian" || !mine.length) {
    return (
      <p className={s.pad}>
        {v.ctx.kind === "guardian"
          ? "알림장은 선생님과 관리자만 쓸 수 있어요."
          : v.ctx.kind === "admin"
            ? <>아직 반이 없어요. <Link href="/admin">기관 관리</Link>에서 반을 먼저 만들어 주세요.</>
            : "아직 담당 반이 배정되지 않았어요. 기관 관리자에게 반 배정을 요청해 주세요."}
      </p>
    );
  }
  const sp = await searchParams;
  const picked = mine.find((c) => String(c.id) === sp.class) ?? mine[0];
  const kind = sp.kind === "announcement" ? "announcement" : "notice";
  const kids = (await repoFor(v).activeGuardians(picked.id))
    .map((g) => ({ child: g.child, photoOk: g.photoOk }))
    .sort((a, b) => a.child.localeCompare(b.child, "ko"));
  return (
    <div className={`${s.pad} ${s.wrap} ${s.stack}`}>
      <div className={s.chips} role="tablist" aria-label="반·종류 고르기">
        {mine.map((c) => (
          <Link key={c.id} role="tab" aria-selected={c.id === picked.id} className={s.chip} href={`/notices/new?class=${c.id}&kind=${kind}`}>
            {c.name}
          </Link>
        ))}
        <span className={s.chipGap} />
        <Link role="tab" aria-selected={kind === "notice"} className={s.chip} href={`/notices/new?class=${picked.id}&kind=notice`}>알림장</Link>
        <Link role="tab" aria-selected={kind === "announcement"} className={s.chip} href={`/notices/new?class=${picked.id}&kind=announcement`}>공지</Link>
      </div>
      <ComposeForm key={`${picked.id}-${kind}`} className={picked.name} classId={picked.id} kind={kind} kids={kids} />
    </div>
  );
}

export default function NewNoticePage(props: PageProps<"/notices/new">) {
  return (
    <>
      <TopBar title="알림장 작성" back="/notices" />
      <Suspense>
        <Compose searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}
