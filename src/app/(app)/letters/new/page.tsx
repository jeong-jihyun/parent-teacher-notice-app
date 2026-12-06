import { Suspense } from "react";
import { requireViewer } from "@/server/viewer";
import { todayKst } from "@/server/orgs";
import { TopBar } from "@/ui";
import { LetterForm } from "../LetterForm";
import s from "../letters.module.css";

async function Body() {
  const v = await requireViewer();
  const mine = v.classes.filter((c) => v.writable.includes(c.id));
  if (v.ctx.kind === "guardian" || !mine.length) return <p className={s.muted}>가정통신문은 담당 반이 있는 선생님과 관리자만 보낼 수 있어요.</p>;
  return <LetterForm classes={mine} minDate={todayKst()} />;
}

export default function NewLetterPage() {
  return (
    <>
      <TopBar title="가정통신문 쓰기" back="/letters" />
      <div className={s.page}>
        <Suspense fallback={<div style={{ minHeight: 400 }} />}>
          <Body />
        </Suspense>
      </div>
    </>
  );
}
