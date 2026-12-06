"use client";

import { useActionState, useState } from "react";
import { NeedDialog } from "@/features/NeedDialog";
import { absenceAction, saveAttendanceAction, type CareState } from "../care/actions";
import c from "../care/care.module.css";

type Kid = { id: number; name: string; status: string | null; note: string | null; notice: { kind: string; reason: string } | null };
const ST = [["present", "출석"], ["absent", "결석"], ["late", "지각"], ["early", "조퇴"]] as const;
const NOTICE = { absent: "결석", late: "지각", early: "조퇴" } as Record<string, string>;

export function SheetForm({ classId, day, kids, future }: { classId: number; day: string; kids: Kid[]; future: boolean }) {
  const [state, action, pending] = useActionState<CareState, FormData>(saveAttendanceAction, null);
  const [need, setNeed] = useState<string[] | null>(null);
  return (
    <form action={action} className={c.card} onSubmit={(e) => { if (future) { e.preventDefault(); setNeed(["오늘이나 지난 날만 출석을 적을 수 있어요. 날짜를 바꿔 주세요."]); } }}>
      <NeedDialog items={need} onClose={() => setNeed(null)} title="아직 저장할 수 없어요" />
      <input type="hidden" name="classId" value={classId} />
      <input type="hidden" name="day" value={day} />
      {!kids.length && <p className={c.muted}>이 반에 등록된 아이가 없어요.</p>}
      {kids.map((k) => {
        const def = k.status ?? (k.notice ? k.notice.kind : "present");
        return (
          <div key={k.id} className={c.kidRow}>
            <input type="hidden" name="childId" value={k.id} />
            <b>{k.name}{k.status ? "" : " · 아직 안 적음"}</b>
            {k.notice && <span className={c.notice}>📩 보호자 알림: {NOTICE[k.notice.kind]} — {k.notice.reason}</span>}
            <div className={c.choices}>
              {ST.map(([v, l]) => (
                <label key={v} className={c.choice}><input type="radio" name={`s_${k.id}`} value={v} defaultChecked={def === v} /><span>{l}</span></label>
              ))}
            </div>
            <input className={c.input} name={`n_${k.id}`} defaultValue={k.note ?? ""} maxLength={100} placeholder="메모 (선택)" />
          </div>
        );
      })}
      {state?.error && <p className={c.err} role="alert">{state.error}</p>}
      {state?.ok && <p className={c.ok} role="status">{state.ok}</p>}
      {kids.length > 0 && <button className={c.btn} disabled={pending}>{pending ? "저장 중…" : "출석 저장"}</button>}
    </form>
  );
}

export function AbsenceForm({ childId, childName, today }: { childId: number; childName: string; today: string }) {
  const [state, action, pending] = useActionState<CareState, FormData>(absenceAction, null);
  const [need, setNeed] = useState<string[] | null>(null);
  return (
    <form
      action={action}
      className={c.card}
      onSubmit={(e) => {
        const r = String(new FormData(e.currentTarget).get("reason") ?? "").trim();
        if (!r) { e.preventDefault(); setNeed(["사유를 적어 주세요. 예: 감기로 병원 진료"]); }
      }}
    >
      <NeedDialog items={need} onClose={() => setNeed(null)} title="아직 보낼 수 없어요" />
      <h2 className={c.h2}>📩 결석·지각·조퇴 알리기 · {childName}</h2>
      <input type="hidden" name="childId" value={childId} />
      <label className={c.field}>날짜<input className={c.input} type="date" name="day" defaultValue={today} min={today} required /></label>
      <div className={c.choices}>
        {Object.entries(NOTICE).map(([v, l], i) => <label key={v} className={c.choice}><input type="radio" name="kind" value={v} defaultChecked={i === 0} /><span>{l}</span></label>)}
      </div>
      <label className={c.field}>사유<input className={c.input} name="reason" maxLength={200} placeholder="예: 감기로 병원 진료" /></label>
      {state?.error && <p className={c.err} role="alert">{state.error}</p>}
      {state?.ok && <p className={c.ok} role="status">{state.ok}</p>}
      <button className={c.btn} disabled={pending}>{pending ? "보내는 중…" : "선생님께 알리기"}</button>
    </form>
  );
}
