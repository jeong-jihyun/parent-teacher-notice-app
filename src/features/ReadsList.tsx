"use client";

import { useMemo, useState } from "react";
import { Avatar, Icon, Pill } from "@/ui";
import s from "./reads.module.css";

export type ReadRow = { id: number; child: string; guardian: string; readAt: string | null; when: string; demoLink: string | null };

/** 보호자별 읽음 목록 + 이름 검색 */
export function ReadsList({ rows }: { rows: ReadRow[] }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => rows.filter((r) => `${r.child} ${r.guardian}`.includes(q.trim())), [rows, q]);
  return (
    <>
      <label className={s.search}>
        <Icon name="search" size={20} />
        <span className="sr-only">학부모 이름 검색</span>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="학부모 이름을 검색하세요" />
      </label>
      <ul className={s.list}>
        {shown.map((r) => (
          <li key={r.id} className={s.row}>
            <Avatar name={r.child} />
            <span className={s.who}>
              <b>
                {r.child} {r.guardian}
              </b>
              <span className={s.when}>{r.when}</span>
            </span>
            {r.readAt ? <Pill tone="done">확인 완료</Pill> : <Pill tone="pending">미확인</Pill>}
            {r.demoLink && (
              <a className={s.demoLink} href={r.demoLink} target="_blank" rel="noreferrer" aria-label={`${r.child} 보호자 개인 링크 열기(데모)`} title="데모: 보호자 개인 링크 열기">
                <Icon name="link" size={18} />
              </a>
            )}
          </li>
        ))}
        {!shown.length && <li className={s.none}>찾는 학부모가 없어요</li>}
      </ul>
    </>
  );
}
