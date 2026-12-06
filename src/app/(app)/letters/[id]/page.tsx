import { notFound } from "next/navigation";
import { Suspense } from "react";
import { NoticeBody } from "@/features/NoticeBody";
import { stamp } from "@/lib/format";
import { getLetter, isClosed, letterResults, myReply } from "@/server/letters";
import { requireViewer, scopeOf } from "@/server/viewer";
import { TopBar } from "@/ui";
import { deleteLetterAction } from "../actions";
import { ReplyForm } from "../ReplyForm";
import s from "../letters.module.css";

async function Body({ params }: { params: PageProps<"/letters/[id]">["params"] }) {
  const id = Number((await params).id);
  const v = await requireViewer();
  const sc = scopeOf(v);
  const l = Number.isInteger(id) ? await getLetter(v.db, sc, id) : null;
  if (!l) notFound();
  const closed = isClosed(l);
  const dl = `${Number(l.deadline.slice(5, 7))}월 ${Number(l.deadline.slice(8))}일`;
  const className = (cid: number) => v.classes.find((c) => c.id === cid)?.name ?? "";

  const head = (
    <section className={s.card}>
      <h1 className={s.title}>{l.title}</h1>
      <p className={s.meta}>
        <span>회신 마감 {dl}{closed ? " (마감됨)" : ""}</span>
        {l.needSignature && <span>· 서명 필요</span>}
        {l.author && <span>· {l.author}</span>}
      </p>
      <NoticeBody body={l.body} bodyHtml={l.bodyHtml} />
    </section>
  );

  if (!sc.staff) {
    const child = v.child!;
    const r = await myReply(v.db, l.id, child.id);
    return (
      <>
        {head}
        {r && (
          <section className={s.card}>
            <p className={s.ok}>{stamp(r.submittedAt)}에 회신했어요{r.signedName ? ` · 서명: ${r.signedName}` : ""}</p>
            {r.signatureKey && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/signature/${r.id}`} alt="내 서명" className={s.sigThumb} style={{ height: 80, justifySelf: "start" }} />
            )}
          </section>
        )}
        {closed ? (
          <p className={s.muted}>마감이 지나 회신을 고칠 수 없어요.</p>
        ) : (
          <ReplyForm letterId={l.id} childId={child.id} questions={l.questions} needSignature={l.needSignature} guardianTitle={child.guardianTitle} initial={r ? { answers: r.answers, signedName: r.signedName } : null} />
        )}
      </>
    );
  }

  const res = await letterResults(v.db, sc, l.id);
  const done = res.rows.filter((r) => r.reply).length;
  return (
    <>
      {head}
      <section className={s.card}>
        <div className={s.head}>
          <h2 className={s.label}>회신 {done}/{res.rows.length}</h2>
          <a className={`${s.btn} ${s.ghost} ${s.small}`} href={`/api/letters/${l.id}/csv`}>엑셀(CSV) 내려받기</a>
        </div>
        <div className={s.bars}>
          {l.questions.filter((q) => res.counts[q.id]).map((q) => {
            const c = res.counts[q.id];
            const max = Math.max(1, done);
            return (
              <div key={q.id} className={s.bar}>
                <b style={{ fontSize: 14, color: "var(--navy)" }}>{q.label}</b>
                {Object.entries(c).map(([k, n]) => (
                  <div key={k} className={s.bar}>
                    <span><span>{k}</span><span>{n}명</span></span>
                    <span className={s.track}><i style={{ width: `${(n / max) * 100}%` }} /></span>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      </section>
      <section className={s.card}>
        <h2 className={s.label}>아이별</h2>
        <div className={s.tableWrap}>
          <table className={s.table}>
            <thead><tr><th>아이</th><th>회신</th>{l.needSignature && <th>서명</th>}{l.questions.map((q, i) => <th key={q.id}>{i + 1}</th>)}</tr></thead>
            <tbody>
              {res.rows.map((r) => (
                <tr key={r.id}>
                  <td><b>{r.name}</b><br /><small className={s.muted}>{className(r.classId)}</small></td>
                  <td>{r.reply ? <span className={`${s.pill} ${s.pillDone}`}>{stamp(r.reply.submittedAt)}</span> : <span className={`${s.pill} ${s.pillWarn}`}>미회신</span>}</td>
                  {l.needSignature && (
                    <td>
                      {r.reply?.signatureKey ? (
                        <a href={`/api/signature/${r.reply.id}`} target="_blank" rel="noreferrer">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={`/api/signature/${r.reply.id}`} alt={`${r.name} 보호자 서명`} className={s.sigThumb} loading="lazy" />
                        </a>
                      ) : "—"}
                      {r.reply?.signedName && <><br /><small className={s.muted}>{r.reply.signedName}</small></>}
                    </td>
                  )}
                  {l.questions.map((q) => {
                    const a = r.reply?.answers[q.id];
                    return <td key={q.id}>{a === undefined ? "—" : a === true ? "동의" : a === false ? "동의 안 함" : Array.isArray(a) ? a.join(", ") : a}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={s.muted}>표의 숫자는 질문 번호예요: {l.questions.map((q, i) => `${i + 1}. ${q.label}`).join(" / ") || "질문 없음"}</p>
      </section>
      {l.classIds.every((c) => v.writable.includes(c)) && (
        <details className={s.danger}>
          <summary>이 통신문 지우기</summary>
          <form action={deleteLetterAction}>
            <input type="hidden" name="id" value={l.id} />
            <label className={s.check}><input type="checkbox" name="sure" value="1" required /> 회신과 서명까지 모두 지워지는 것을 확인했어요</label>
            <button className={s.dangerBtn}>지우기</button>
          </form>
        </details>
      )}
    </>
  );
}

export default function LetterPage({ params }: PageProps<"/letters/[id]">) {
  return (
    <>
      <TopBar title="가정통신문" back="/letters" />
      <div className={s.page}>
        <Suspense fallback={<div style={{ minHeight: 300 }} />}>
          <Body params={params} />
        </Suspense>
      </div>
    </>
  );
}
