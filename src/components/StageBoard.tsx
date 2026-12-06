"use client";

import { useState } from "react";
import Link from "next/link";
import { CURRENT_STAGE, STAGES, STATE_LABEL, progress } from "@/lib/stages";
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
                  <span className={styles[s.state]}>{STATE_LABEL[s.state]}</span>
                </button>
                {isSel && (
                  <div className={styles.inlineDetail}>
                    <p>{s.summary}</p>
                    {s.reviewLink && (
                      <Link href={s.reviewLink} className={styles.reviewLink}>
                        검수 화면 열기 →
                      </Link>
                    )}
                  </div>
                )}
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
        <span className={styles[`pill_${current.state}`]}>{STATE_LABEL[current.state]}</span>
        <p className={styles.detailBody}>{current.summary}</p>
        {current.reviewLink && (
          <Link href={current.reviewLink} className={styles.reviewButton}>
            검수 화면 열기 →
          </Link>
        )}
      </section>
    </div>
  );
}
