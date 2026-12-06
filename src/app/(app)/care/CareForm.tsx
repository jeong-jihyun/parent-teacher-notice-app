"use client";

/** 보호자: 투약의뢰서·귀가동의서 쓰기(손가락 서명) */
import { startTransition, useActionState, useState } from "react";
import { NeedDialog } from "@/features/NeedDialog";
import { SignaturePad } from "@/features/SignaturePad";
import { submitCareAction, type CareState } from "./actions";
import c from "./care.module.css";

export function CareForm({ kind, childId, childName, guardianTitle, today }: { kind: "medication" | "pickup"; childId: number; childName: string; guardianTitle: string; today: string }) {
  const [state, action, pending] = useActionState<CareState, FormData>(submitCareAction, null);
  const [sig, setSig] = useState<string | null>(null);
  const [need, setNeed] = useState<string[] | null>(null);
  const [key, setKey] = useState(0);
  const med = kind === "medication";
  return (
    <form
      key={key}
      className={c.card}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const get = (k: string) => String(fd.get(k) ?? "").trim();
        const r = (med
          ? [!get("d_medicine") && "약 이름을 적어 주세요.", !get("d_symptom") && "증상을 적어 주세요.", !get("d_dose") && "용량을 적어 주세요.", !get("d_times") && "먹일 시간을 적어 주세요."]
          : [!get("d_pickupName") && "데려갈 분 이름을 적어 주세요.", !get("d_relation") && "아이와의 관계를 적어 주세요.", !get("d_phone") && "연락처를 적어 주세요."]
        ).concat([!get("signedName") && "서명한 분 이름을 적어 주세요.", !sig && "아래 칸에 손가락으로 서명해 주세요."]).filter(Boolean) as string[];
        if (r.length) return setNeed(r);
        fd.set("signature", sig!);
        startTransition(() => action(fd));
        if (!state?.error) setTimeout(() => { setKey((k) => k + 1); setSig(null); }, 0);
      }}
    >
      <NeedDialog items={need} onClose={() => setNeed(null)} title="아직 보낼 수 없어요" />
      <h2 className={c.h2}>{med ? "💊 투약의뢰서 쓰기" : "🏠 귀가동의서 쓰기"} · {childName}</h2>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="childId" value={childId} />
      <label className={c.field}>날짜<input className={c.input} type="date" name="day" defaultValue={today} min={today} required /></label>
      {med ? (
        <>
          <div className={c.row}>
            <label className={c.field}>약 이름*<input className={c.input} name="d_medicine" maxLength={40} placeholder="예: 해열 시럽" /></label>
            <label className={c.field}>증상*<input className={c.input} name="d_symptom" maxLength={60} placeholder="예: 기침, 콧물" /></label>
          </div>
          <div className={c.row}>
            <label className={c.field}>용량*<input className={c.input} name="d_dose" maxLength={40} placeholder="예: 5ml / 1포" /></label>
            <label className={c.field}>먹일 시간*<input className={c.input} name="d_times" maxLength={40} placeholder="예: 점심 먹고 12:30" /></label>
          </div>
          <div className={c.field}>보관
            <div className={c.choices}>
              <label className={c.choice}><input type="radio" name="d_storage" value="실온" defaultChecked /><span>실온</span></label>
              <label className={c.choice}><input type="radio" name="d_storage" value="냉장" /><span>냉장</span></label>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className={c.field}>귀가 방법
            <div className={c.choices}>
              {["보호자", "차량", "기타"].map((m, i) => <label key={m} className={c.choice}><input type="radio" name="d_method" value={m} defaultChecked={i === 0} /><span>{m === "보호자" ? "보호자가 데려감" : m === "차량" ? "기관 차량" : "기타"}</span></label>)}
            </div>
          </div>
          <div className={c.row}>
            <label className={c.field}>데려갈 분 이름*<input className={c.input} name="d_pickupName" maxLength={20} /></label>
            <label className={c.field}>아이와의 관계*<input className={c.input} name="d_relation" maxLength={20} placeholder="예: 할머니" /></label>
          </div>
          <div className={c.row}>
            <label className={c.field}>연락처*<input className={c.input} name="d_phone" inputMode="tel" maxLength={20} placeholder="010-0000-0000" /></label>
            <label className={c.field}>귀가 시간<input className={c.input} type="time" name="d_time" /></label>
          </div>
        </>
      )}
      <label className={c.field}>전할 말<textarea className={c.textarea} name="d_note" maxLength={200} rows={2} /></label>
      <label className={c.field}>서명한 분*<input className={c.input} name="signedName" maxLength={20} defaultValue={`${childName} ${guardianTitle}`} /></label>
      <SignaturePad onChange={setSig} />
      {state?.error && <p className={c.err} role="alert">{state.error}</p>}
      {state?.ok && <p className={c.ok} role="status">{state.ok}</p>}
      <button className={c.btn} disabled={pending}>{pending ? "보내는 중…" : med ? "투약의뢰서 보내기" : "귀가동의서 보내기"}</button>
    </form>
  );
}
