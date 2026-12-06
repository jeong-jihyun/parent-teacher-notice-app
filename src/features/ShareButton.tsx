"use client";

import { useState } from "react";
import { Icon } from "@/ui/Icon";
import s from "@/ui/ui.module.css";

/** 공유: 휴대폰은 공유 시트, 아니면 주소 복사 */
export function ShareButton({ title }: { title: string }) {
  const [copied, setCopied] = useState(false);
  async function share() {
    const url = location.href;
    try {
      if (navigator.share) await navigator.share({ title, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }
    } catch {
      /* 사용자가 취소 */
    }
  }
  return (
    <button type="button" className={s.iconBtn} onClick={share} aria-label={copied ? "주소를 복사했어요" : "공유"}>
      <Icon name={copied ? "check" : "share"} />
    </button>
  );
}
