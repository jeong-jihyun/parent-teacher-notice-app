"use client";

/** 엑셀 양식 내려받기 → 적어서 한꺼번에 올리기 */
import { startTransition, useActionState, useRef, useState } from "react";
import { NeedDialog } from "@/features/NeedDialog";
import { importCalendarAction, type ImportState } from "./actions";
import c from "./calendar.module.css";

export function CalendarImport({ month }: { month: string }) {
  const [state, action, pending] = useActionState<ImportState, FormData>(importCalendarAction, null);
  const [file, setFile] = useState<File | null>(null);
  const [need, setNeed] = useState<string[] | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  const [closed, setClosed] = useState<ImportState>(null);
  const shown = need ?? (state?.errors?.length && closed !== state ? state.errors : null);
  return (
    <div className={c.import}>
      <NeedDialog items={shown} onClose={() => { setNeed(null); setClosed(state); }} title="엑셀을 올리지 못했어요" />
      <b className={c.importTitle}>📊 엑셀로 한꺼번에 올리기</b>
      <p className={c.help}>양식을 내려받아 일정·주요행사·식단 시트에 적은 뒤 그 파일을 올리세요. 같은 날짜는 새 내용으로 바뀌어요.</p>
      <div className={c.importRow}>
        <a className={`${c.btn} ${c.ghostBtn}`} href={`/api/calendar/template?m=${month}`} download>① {Number(month.slice(5))}월 양식 내려받기</a>
        <button type="button" className={`${c.btn} ${c.ghostBtn}`} onClick={() => ref.current?.click()}>② {file ? "다른 파일 고르기" : "적은 파일 고르기"}</button>
        <input ref={ref} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = ""; }} />
      </div>
      {file && <p className={c.help}>고른 파일: <b>{file.name}</b></p>}
      <button
        type="button"
        className={c.btn}
        disabled={pending}
        onClick={() => {
          if (!file) return setNeed(["② 적은 엑셀 파일을 먼저 골라 주세요. 양식이 없으면 ①에서 내려받으세요."]);
          const fd = new FormData();
          fd.set("file", file);
          startTransition(() => action(fd));
        }}
      >
        {pending ? "올리는 중…" : "③ 올리기"}
      </button>
      {state?.ok && <p className={c.ok} role="status">{state.ok}</p>}
    </div>
  );
}
