"use client";

/** 보호자 회신: 답하기 + 손가락 서명 */
import { NeedDialog } from "@/features/NeedDialog";
import { startTransition, useActionState, useState } from "react";
import type { LetterAnswer, LetterQuestion } from "@/db/schema";
import { replyAction, type FormState } from "./actions";
import { SignaturePad } from "@/features/SignaturePad";
import s from "./letters.module.css";

export function ReplyForm({
  letterId, childId, questions, needSignature, initial, guardianTitle,
}: {
  letterId: number; childId: number; questions: LetterQuestion[]; needSignature: boolean;
  initial: { answers: Record<string, LetterAnswer>; signedName: string | null } | null; guardianTitle: string;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(replyAction, null);
  const [ans, setAns] = useState<Record<string, LetterAnswer>>(initial?.answers ?? {});
  const [sig, setSig] = useState<string | null>(null);
  const [name, setName] = useState(initial?.signedName ?? "");
  const set = (id: string, v: LetterAnswer) => setAns((x) => ({ ...x, [id]: v }));

  const missing = questions.filter((q) => q.required && (q.type === "agree" ? ans[q.id] !== true : q.type === "multi" ? !(ans[q.id] as string[] | undefined)?.length : !String(ans[q.id] ?? "").trim()));
  const [need, setNeed] = useState<string[] | null>(null);
  const reasons = [
    missing.length > 0 && `꼭 답해야 하는 질문이 ${missing.length}개 남았어요.`,
    needSignature && !sig && (initial ? "고쳐서 다시 내려면 서명을 다시 해 주세요." : "서명해 주세요."),
    needSignature && !name.trim() && "서명한 분 이름을 적어 주세요.",
  ].filter(Boolean) as string[];

  return (
    <form
      className={s.card}
      onSubmit={(e) => {
        e.preventDefault();
        if (reasons.length) return setNeed(reasons);
        const fd = new FormData();
        fd.set("letterId", String(letterId));
        fd.set("childId", String(childId));
        fd.set("answers", JSON.stringify(ans));
        if (sig) fd.set("signature", sig);
        fd.set("signedName", name);
        startTransition(() => action(fd));
      }}
    >
      <h2 className={s.label}>{initial ? "회신 고치기" : "회신하기"}</h2>
      {questions.map((q, i) => (
        <div key={q.id} className={s.answer}>
          <b>{i + 1}. {q.label}{q.required ? " *" : ""}</b>
          {q.type === "agree" && (
            <label className={s.opt}><input type="checkbox" checked={ans[q.id] === true} onChange={(e) => set(q.id, e.target.checked)} /> 네, 동의합니다</label>
          )}
          {q.type === "choice" && q.options!.map((o) => (
            <label key={o} className={s.opt}><input type="radio" name={q.id} checked={ans[q.id] === o} onChange={() => set(q.id, o)} /> {o}</label>
          ))}
          {q.type === "multi" && q.options!.map((o) => {
            const cur = (ans[q.id] as string[] | undefined) ?? [];
            return (
              <label key={o} className={s.opt}>
                <input type="checkbox" checked={cur.includes(o)} onChange={(e) => set(q.id, e.target.checked ? [...cur, o] : cur.filter((x) => x !== o))} /> {o}
              </label>
            );
          })}
          {q.type === "text" && <textarea className={s.textarea} maxLength={500} value={String(ans[q.id] ?? "")} onChange={(e) => set(q.id, e.target.value)} aria-label={q.label} />}
        </div>
      ))}
      {needSignature && (
        <>
          <span className={s.label}>서명</span>
          <SignaturePad onChange={setSig} />
          <input className={s.input} value={name} onChange={(e) => setName(e.target.value)} maxLength={20} placeholder={`서명한 분 이름 (예: 김지우 ${guardianTitle})`} aria-label="서명한 분 이름" />
        </>
      )}
      {state?.error && <p className={s.err} role="alert">{state.error}</p>}
      {state?.ok && <p className={s.ok} role="status">{state.ok}</p>}
      <NeedDialog items={need} onClose={() => setNeed(null)} title="아직 회신을 보낼 수 없어요" />
      <button type="submit" className={s.btn} disabled={pending}>{pending ? "보내는 중…" : initial ? "고친 회신 보내기" : "회신 보내기"}</button>
      {!pending && reasons.length > 0 && <ul className={`${s.muted} ${s.reasons}`}>{reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
    </form>
  );
}
