import Link from "next/link";
import { Suspense } from "react";
import { eq, inArray } from "drizzle-orm";
import * as t from "@/db/schema";
import { isClosed, listLetters } from "@/server/letters";
import { requireViewer, scopeOf } from "@/server/viewer";
import s from "./letters.module.css";

export const metadata = { title: "가정통신문 · 다정한 알림장" };

async function Body({ searchParams }: { searchParams: PageProps<"/letters">["searchParams"] }) {
  const v = await requireViewer();
  const sc = scopeOf(v);
  const letters = await listLetters(v.db, sc);
  const sp = await searchParams;
  const ids = letters.map((l) => l.id);
  const replies = ids.length ? await v.db.select({ letterId: t.letterReplies.letterId, childId: t.letterReplies.childId }).from(t.letterReplies).where(inArray(t.letterReplies.letterId, ids)) : [];
  const kids = sc.staff ? await v.db.select({ id: t.children.id, classId: t.children.classId }).from(t.children).where(eq(t.children.orgId, v.orgId)) : [];
  return (
    <>
      <div className={s.head}>
        <h1 className={s.title}>가정통신문</h1>
        {sc.staff && v.writable.length > 0 && <Link href="/letters/new" className={s.btn}>+ 새 통신문</Link>}
      </div>
      {typeof sp.err === "string" && <p className={s.err}>{sp.err}</p>}
      {!letters.length && <p className={s.muted}>아직 받은(보낸) 가정통신문이 없어요.</p>}
      <ul className={s.list}>
        {letters.map((l) => {
          const closed = isClosed(l);
          const mine = v.child ? replies.some((r) => r.letterId === l.id && r.childId === v.child!.id) : false;
          const total = kids.filter((k) => l.classIds.includes(k.classId)).length;
          const done = replies.filter((r) => r.letterId === l.id).length;
          const dl = `${Number(l.deadline.slice(5, 7))}/${Number(l.deadline.slice(8))}`;
          return (
            <li key={l.id}>
              <Link href={`/letters/${l.id}`} className={s.row}>
                <span className={s.rowMain}>
                  <b>{l.title}</b>
                  <small>마감 {dl}{l.needSignature ? " · 서명 필요" : ""}{sc.staff ? ` · ${l.classIds.map((c) => v.classes.find((x) => x.id === c)?.name).filter(Boolean).join(", ")}` : ""}</small>
                </span>
                {sc.staff ? (
                  <span className={`${s.pill} ${closed ? s.pillOff : ""}`}>{done}/{total} 회신{closed ? " · 마감" : ""}</span>
                ) : mine ? (
                  <span className={`${s.pill} ${s.pillDone}`}>회신함</span>
                ) : closed ? (
                  <span className={`${s.pill} ${s.pillOff}`}>마감</span>
                ) : (
                  <span className={`${s.pill} ${s.pillWarn}`}>회신 필요</span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

export default function LettersPage(props: PageProps<"/letters">) {
  return (
    <div className={s.page}>
      <Suspense fallback={<div style={{ minHeight: 300 }} />}>
        <Body searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
