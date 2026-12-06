import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { relTime } from "@/lib/format";
import { dmInbox } from "@/server/dm";
import { dmScopeOf, requireViewer } from "@/server/viewer";
import m from "./messages.module.css";

export const metadata = { title: "1:1 대화 · 다정한 알림장" };

async function Body() {
  const v = await requireViewer();
  if (v.child) redirect(`/messages/${v.child.id}`);
  const inbox = await dmInbox(v.db, dmScopeOf(v));
  const now = new Date();
  const cls = (id: number) => v.classes.find((c) => c.id === id)?.name ?? "";
  return (
    <>
      <h1 className={m.title}>1:1 대화</h1>
      <p className={m.muted}>아이마다 보호자와 나누는 개별 알림장·문의예요. 담임 선생님과 기관 관리자만 볼 수 있어요.</p>
      {!inbox.length && <p className={m.muted}>담당 반 원아가 없어요.</p>}
      <ul className={m.list}>
        {inbox.map((k) => (
          <li key={k.id}>
            <Link href={`/messages/${k.id}#end`} className={m.row}>
              <span className={m.avatar} aria-hidden="true">{k.name.slice(-2)}</span>
              <span className={m.rowMain}>
                <b>{k.name} <small className={m.muted} style={{ display: "inline" }}>{cls(k.classId)} · {k.guardianTitle}{k.linked ? "" : " (보호자 미연결)"}</small></b>
                <small>{k.last ? `${k.last.senderRole === "guardian" ? "보호자: " : ""}${k.last.body}` : "아직 대화가 없어요"}</small>
              </span>
              {k.last && <small className={m.muted}>{relTime(k.last.createdAt, now)}</small>}
              {k.unread > 0 && <span className={m.badge} aria-label={`안 읽은 글 ${k.unread}개`}>{k.unread}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function MessagesPage() {
  return (
    <div className={m.page}>
      <Suspense fallback={<div style={{ minHeight: 300 }} />}>
        <Body />
      </Suspense>
    </div>
  );
}
