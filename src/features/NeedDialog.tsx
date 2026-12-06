"use client";

/**
 * 버튼을 눌렀는데 아직 진행할 수 없을 때 띄우는 안내창(모든 화면 공용).
 * 버튼은 꺼 두지 말고 눌리게 둔 뒤, 부족한 것을 이 창으로 알려 준다.
 */
import { useEffect, useRef } from "react";
import d from "./needDialog.module.css";

export function NeedDialog({ items, onClose, title = "아직 진행할 수 없어요" }: { items: string[] | null; onClose: () => void; title?: string }) {
  const ok = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (items?.length) ok.current?.focus();
  }, [items]);
  if (!items?.length) return null;
  return (
    <div className={d.back} role="presentation" onClick={onClose}>
      <div className={d.box} role="alertdialog" aria-modal="true" aria-labelledby="need-title" onClick={(e) => e.stopPropagation()}>
        <p id="need-title" className={d.title}>⚠️ {title}</p>
        <ul className={d.list}>
          {items.map((r) => <li key={r}>{r}</li>)}
        </ul>
        <button ref={ok} type="button" className={d.ok} onClick={onClose}>확인</button>
      </div>
    </div>
  );
}
