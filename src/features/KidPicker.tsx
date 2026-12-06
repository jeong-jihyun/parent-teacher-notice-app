"use client";

/**
 * 사진·영상에 나온 아이 고르기(모든 화면 공용).
 * 동의한 아이만 고를 수 있고, 동의하지 않은 아이는 따로 묶어 왜 못 고르는지 바로 보여 준다.
 */
import { useState } from "react";
import k from "./kidPicker.module.css";

export type PickKid = { child: string; photoOk: boolean };
export const NO_KIDS = "__none__";

export function KidPicker({
  kids, picked, setPicked, what = "사진", allowNoKids = false,
}: {
  kids: PickKid[];
  picked: string[];
  setPicked: (f: (x: string[]) => string[]) => void;
  what?: "사진" | "영상";
  allowNoKids?: boolean;
}) {
  const [why, setWhy] = useState<string | null>(null);
  const ok = kids.filter((x) => x.photoOk);
  const no = kids.filter((x) => !x.photoOk);
  const none = picked.includes(NO_KIDS);
  const toggle = (name: string) => setPicked((x) => (x.includes(name) ? x.filter((y) => y !== name) : [...x.filter((y) => y !== NO_KIDS), name]));
  return (
    <div className={k.box}>
      <p className={k.q}>📸 이 {what}에 누가 나왔나요?</p>
      <p className={k.help}>나온 아이를 모두 눌러 주세요. 보호자가 <b>사진 공개에 동의한 아이</b>만 올릴 수 있어요.</p>

      {kids.length === 0 && <p className={k.warn}>이 반에 등록된 아이가 없어요. 기관 관리 → 원아 명단에서 먼저 등록해 주세요.</p>}

      {ok.length > 0 && (
        <div className={k.chips} role="group" aria-label="공개에 동의한 아이">
          {ok.map((x) => {
            const on = picked.includes(x.child);
            return (
              <button key={x.child} type="button" className={k.chip} aria-pressed={on} onClick={() => toggle(x.child)}>
                <span className={k.box2} aria-hidden="true">{on ? "✓" : ""}</span>
                {x.child}
              </button>
            );
          })}
        </div>
      )}

      {allowNoKids && (
        <button type="button" className={`${k.chip} ${k.noneChip}`} aria-pressed={none} onClick={() => setPicked(() => (none ? [] : [NO_KIDS]))}>
          <span className={k.box2} aria-hidden="true">{none ? "✓" : ""}</span>
          아이가 나오지 않았어요 (풍경·작품·음식 등)
        </button>
      )}

      {no.length > 0 && (
        <div className={k.noGroup}>
          <p className={k.noTitle}>🔒 공개에 동의하지 않은 아이 — 이 아이가 나온 {what}은 올릴 수 없어요</p>
          <div className={k.chips}>
            {no.map((x) => (
              <button key={x.child} type="button" className={`${k.chip} ${k.locked}`} onClick={() => setWhy(x.child)}>
                🔒 {x.child}
              </button>
            ))}
          </div>
          {why && (
            <p className={k.warn} role="alert">
              {why} 보호자가 아직 사진 공개에 동의하지 않았어요. {why}가 나온 {what}은 올리지 말아 주세요. 동의를 받았다면 기관 관리 → 원아 명단에서 ‘사진 동의’를 켜면 고를 수 있어요.
            </p>
          )}
        </div>
      )}

      {ok.length === 0 && kids.length > 0 && !allowNoKids && (
        <p className={k.warn}>이 반에는 사진 공개에 동의한 아이가 아직 없어서 올릴 수 없어요. 기관 관리 → 원아 명단에서 ‘사진 동의’를 확인해 주세요.</p>
      )}

      <p className={k.status} aria-live="polite">
        {none ? "✓ 아이가 나오지 않은 사진으로 올려요" : picked.length ? `✓ 고른 아이: ${picked.join(", ")}` : "아직 고르지 않았어요"}
      </p>
    </div>
  );
}
