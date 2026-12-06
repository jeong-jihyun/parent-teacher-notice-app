"use client";

import { useState } from "react";
import { CURRENT_STAGE, STAGES, progress } from "@/lib/stages";
import styles from "./StageBoard.module.css";
import { ViewportBadge } from "./ViewportBadge";

/** 진행 현황: 휴대폰은 목록 1단(누르면 펼침), 520px 이상은 목록 + 상세 2단 */
export function StageBoard() {
  const [selected, setSelected] = useState(CURRENT_STAGE);
  const p = progress();
  const current = STAGES.find((s) => s.no === selected) ?? STAGES[0];

  return (
    <div className={styles.board}>
      <section className={styles.listPane} aria-label="단계 목록">
        <header className={styles.header}>
          <p className={styles.caption}>가칭 · 개발 미리보기</p>
          <h1 className={styles.title}>다정한 알림장</h1>
        </header>

        <div className={styles.summary}>
          <p className={styles.caption}>현재 단계</p>
          <p className={styles.summaryText}>
            {CURRENT_STAGE}단계 · {p.done}/{p.total} 완료 ({p.percent}%)
          </p>
          <div className={styles.bar} role="progressbar" aria-valuenow={p.percent} aria-valuemin={0} aria-valuemax={100} aria-label="전체 진행률">
            <div style={{ width: `${p.percent}%` }} />
          </div>
        </div>

        <ol className={styles.list}>
          {STAGES.map((s) => {
            const isSel = s.no === selected;
            return (
              <li key={s.no}>
                <button
                  type="button"
                  className={styles.item}
                  aria-pressed={isSel}
                  aria-controls="stage-detail"
                  onClick={() => setSelected(s.no)}
                >
                  <span>
                    {s.no}. {s.title}
                  </span>
                  <span className={s.done ? styles.done : styles.todo}>{s.done ? "✓ 완료" : "예정"}</span>
                </button>
                {isSel && <p className={styles.inlineDetail}>{s.summary}</p>}
              </li>
            );
          })}
        </ol>

        <p className={styles.note}>실제 문자·푸시 발송은 하지 않습니다. 화면의 이름·데이터는 모두 가짜입니다.</p>
        <p className={styles.note}>
          <ViewportBadge />
        </p>
      </section>

      <section id="stage-detail" className={styles.detailPane} aria-live="polite" aria-label="단계 상세">
        <p className={styles.caption}>{current.no}단계</p>
        <h2 className={styles.detailTitle}>{current.title}</h2>
        <span className={current.done ? styles.pillDone : styles.pillTodo}>{current.done ? "✓ 완료" : "예정"}</span>
        <p className={styles.detailBody}>{current.summary}</p>
      </section>
    </div>
  );
}
