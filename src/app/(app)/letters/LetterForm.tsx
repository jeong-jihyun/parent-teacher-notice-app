"use client";

/** 가정통신문 쓰기: 받는 반·마감일·서명 여부·질문 만들기 */
import { NeedDialog } from "@/features/NeedDialog";
import { startTransition, useActionState, useState } from "react";
import { RichEditor } from "@/features/RichEditor";
import { createLetterAction, type FormState } from "./actions";
import s from "./letters.module.css";

type Q = { key: number; type: "agree" | "choice" | "multi" | "text"; label: string; options: string; required: boolean };
const TYPE: Record<Q["type"], string> = { agree: "동의(체크)", choice: "하나 고르기", multi: "여러 개 고르기", text: "글로 답하기" };
let seq = 0;
const blank = (type: Q["type"] = "agree"): Q => ({ key: ++seq, type, label: "", options: "", required: true });

export function LetterForm({ classes, minDate }: { classes: { id: number; name: string }[]; minDate: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(createLetterAction, null);
  const [title, setTitle] = useState("");
  const [html, setHtml] = useState("");
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<number[]>(classes.length === 1 ? [classes[0].id] : []);
  const [deadline, setDeadline] = useState("");
  const [sign, setSign] = useState(true);
  const [qs, setQs] = useState<Q[]>([blank("agree")]);
  const set = (k: number, p: Partial<Q>) => setQs((x) => x.map((q) => (q.key === k ? { ...q, ...p } : q)));

  const [need, setNeed] = useState<string[] | null>(null);
  const reasons = [
    !title.trim() && "제목을 적어 주세요.",
    !text.trim() && "내용을 적어 주세요.",
    !picked.length && "받을 반을 골라 주세요.",
    !deadline && "마감일을 골라 주세요.",
    qs.some((q) => !q.label.trim()) && "질문 내용을 모두 적어 주세요.",
    qs.some((q) => (q.type === "choice" || q.type === "multi") && q.options.split("\n").filter((o) => o.trim()).length < 2) && "고르는 질문에는 보기를 2개 이상 넣어 주세요.",
  ].filter(Boolean) as string[];

  function submit() {
    const fd = new FormData();
    fd.set("title", title);
    fd.set("bodyHtml", html);
    picked.forEach((c) => fd.append("classId", String(c)));
    fd.set("deadline", deadline);
    if (sign) fd.set("needSignature", "1");
    fd.set("questions", JSON.stringify(qs.map((q) => ({ type: q.type, label: q.label, required: q.required, options: q.type === "choice" || q.type === "multi" ? q.options.split("\n").map((o) => o.trim()).filter(Boolean) : undefined }))));
    startTransition(() => action(fd));
  }

  return (
    <form className={s.card} onSubmit={(e) => { e.preventDefault(); if (reasons.length) setNeed(reasons); else submit(); }}>
      <NeedDialog items={need} onClose={() => setNeed(null)} title="가정통신문을 아직 보낼 수 없어요" />
      <label className={s.field}>
        <span className={s.label}>제목</span>
        <input className={s.input} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} placeholder="예) 엑스포 과학공원 체험학습 참가 동의서" />
      </label>
      <div className={s.field}>
        <span className={s.label}>내용</span>
        <RichEditor allowImages={false} onImages={async () => []} maxChars={3000} length={[...text].length} placeholder="안내할 내용을 적어 주세요." onChange={(h, t) => { setHtml(h); setText(t); }} />
      </div>
      <div className={s.field}>
        <span className={s.label}>받는 반</span>
        <div className={s.chips}>
          {classes.map((c) => {
            const on = picked.includes(c.id);
            return (
              <button key={c.id} type="button" className={s.chip} aria-pressed={on} onClick={() => setPicked((x) => (on ? x.filter((y) => y !== c.id) : [...x, c.id]))}>
                {on ? "✓ " : ""}{c.name}
              </button>
            );
          })}
        </div>
      </div>
      <label className={s.field}>
        <span className={s.label}>회신 마감일</span>
        <input className={s.input} type="date" min={minDate} value={deadline} onChange={(e) => setDeadline(e.target.value)} />
      </label>
      <label className={s.check}>
        <input type="checkbox" checked={sign} onChange={(e) => setSign(e.target.checked)} /> 보호자 손가락 서명 받기
      </label>

      <div className={s.field}>
        <span className={s.label}>질문</span>
        {qs.map((q, i) => (
          <div key={q.key} className={s.q}>
            <div className={s.qHead}>
              <span className={s.qNum}>{i + 1}</span>
              <select className={s.select} style={{ minHeight: 40, width: "auto" }} value={q.type} onChange={(e) => set(q.key, { type: e.target.value as Q["type"] })} aria-label={`${i + 1}번 질문 종류`}>
                {Object.entries(TYPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <button type="button" className={s.qDel} onClick={() => setQs((x) => x.filter((y) => y.key !== q.key))}>빼기</button>
            </div>
            <input className={s.input} value={q.label} onChange={(e) => set(q.key, { label: e.target.value })} maxLength={200}
              placeholder={q.type === "agree" ? "예) 체험학습 참가에 동의합니다" : q.type === "text" ? "예) 선생님께 전할 말" : "예) 도시락을 준비하시나요?"} aria-label={`${i + 1}번 질문 내용`} />
            {(q.type === "choice" || q.type === "multi") && (
              <textarea className={s.textarea} value={q.options} onChange={(e) => set(q.key, { options: e.target.value })} placeholder={"보기를 한 줄에 하나씩\n예) 준비함\n준비 안 함"} aria-label={`${i + 1}번 보기`} />
            )}
            <label className={s.check}><input type="checkbox" checked={q.required} onChange={(e) => set(q.key, { required: e.target.checked })} /> 꼭 답해야 함</label>
          </div>
        ))}
        {qs.length < 20 && <button type="button" className={`${s.btn} ${s.ghost}`} onClick={() => setQs((x) => [...x, blank("choice")])}>+ 질문 추가</button>}
        {!qs.length && <p className={s.muted}>질문 없이 보내면 확인 회신(서명)만 받아요.</p>}
      </div>

      {state?.error && <p className={s.err} role="alert">{state.error}</p>}
      <button type="submit" className={s.btn} disabled={pending}>{pending ? "보내는 중…" : "가정통신문 보내기"}</button>
      {!pending && reasons.length > 0 && <ul className={`${s.muted} ${s.reasons}`}>{reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
    </form>
  );
}
