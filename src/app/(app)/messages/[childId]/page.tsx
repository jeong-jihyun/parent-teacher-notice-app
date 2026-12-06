import { notFound } from "next/navigation";
import { Suspense } from "react";
import { longDate, stamp } from "@/lib/format";
import { dmThread, markDmRead } from "@/server/dm";
import { dmScopeOf, requireViewer } from "@/server/viewer";
import { TopBar } from "@/ui";
import { sendDmAction } from "../actions";
import m from "../messages.module.css";

const kstDay = (iso: string) => new Date(Date.parse(iso) + 9 * 3_600_000).toISOString().slice(0, 10);

async function Body({ params, searchParams }: { params: PageProps<"/messages/[childId]">["params"]; searchParams: PageProps<"/messages/[childId]">["searchParams"] }) {
  const childId = Number((await params).childId);
  const v = await requireViewer();
  const s = dmScopeOf(v);
  const th = Number.isInteger(childId) ? await dmThread(v.db, s, childId) : null;
  if (!th) notFound();
  await markDmRead(v.db, v.userId, childId);
  const sp = await searchParams;
  return (
    <>
      <TopBar title={s.role === "guardian" ? "선생님과 1:1" : `${th.child.name} ${th.child.guardianTitle}`} back={s.role === "guardian" ? "/" : "/messages"} />
      <div className={m.page}>
        <section className={m.chat} aria-label="대화">
          {!th.messages.length && <p className={m.muted}>{s.role === "guardian" ? "선생님께 궁금한 점이나 전할 말을 남겨 주세요. 담임 선생님과 원장(관리자)님이 볼 수 있어요." : "보호자에게 개별 알림장을 보내 보세요. 보호자와 관리자만 볼 수 있어요."}</p>}
          {th.messages.map((msg, i) => {
            const showDay = i === 0 || kstDay(msg.createdAt) !== kstDay(th.messages[i - 1].createdAt);
            const mine = msg.senderId === v.userId;
            return (
              <div key={msg.id} style={{ display: "contents" }}>
                {showDay && <span className={m.day}>{longDate(msg.createdAt)}</span>}
                <div className={`${m.msg} ${mine ? m.mine : ""} ${msg.senderRole === "admin" ? m.admin : ""}`}>
                  <span className={m.who}>{mine ? "나" : msg.senderName} · {stamp(msg.createdAt)}</span>
                  <p className={m.bubble}>{msg.body}</p>
                </div>
              </div>
            );
          })}
          <span id="end" />
        </section>
        {typeof sp.err === "string" && <p className={m.err} role="alert">{sp.err}</p>}
        <form action={sendDmAction} className={m.compose}>
          <input type="hidden" name="childId" value={childId} />
          <textarea name="body" className={m.input} rows={1} maxLength={1000} placeholder={s.role === "guardian" ? "선생님께 메시지 쓰기" : "보호자에게 메시지 쓰기"} aria-label="메시지" required />
          <button className={m.send}>보내기</button>
        </form>
        <p className={m.note}>이 대화는 {s.role === "guardian" ? "담임 선생님과 기관 관리자" : "보호자와 기관 관리자"}도 볼 수 있어요. 실제 문자·알림은 아직 보내지 않아요.</p>
      </div>
    </>
  );
}

export default function ThreadPage(props: PageProps<"/messages/[childId]">) {
  return (
    <Suspense fallback={<div style={{ minHeight: 300 }} />}>
      <Body params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
