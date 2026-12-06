import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { runSelfCheck } from "@/engine/selfcheck";
import styles from "./page.module.css";

export const metadata: Metadata = { title: "엔진 점검 (개발용)", robots: { index: false, follow: false } };

async function Results() {
  await connection(); // 요청마다 새로 실행
  const { results, ms } = await runSelfCheck();
  const passed = results.filter((r) => r.passed).length;
  const allOk = passed === results.length;
  return (
    <>
      <div className={allOk ? styles.summaryOk : styles.summaryFail} role="status">
        <p className={styles.caption}>방금 실행한 결과 · {ms}ms</p>
        <p className={styles.summaryText}>
          {allOk ? "✓" : "✕"} 규칙 {results.length}개 중 {passed}개 통과
        </p>
      </div>
      <ol className={styles.grid}>
        {results.map((r) => (
          <li key={r.no} className={styles.card}>
            <div className={styles.cardHead}>
              <h2 className={styles.cardTitle}>
                {r.no}. {r.title}
              </h2>
              <span className={r.passed ? styles.pass : styles.fail}>{r.passed ? "✓ 통과" : "✕ 실패"}</span>
            </div>
            <p className={styles.rule}>{r.rule}</p>
            <ul className={styles.evidence}>
              {r.evidence.map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </>
  );
}

export default function EngineCheckPage() {
  return (
    <AppShell active="">
      <main className={styles.page}>
        <header className={styles.header}>
          <Link href="/" className={styles.back}>
            ← 진행 현황
          </Link>
          <p className={styles.caption}>2단계 검수용 · 개발 화면</p>
          <h1 className={styles.title}>엔진 점검</h1>
          <p className={styles.intro}>
            TypeScript로 옮긴 엔진 규칙을 가짜 데이터로 지금 실행한 결과입니다. 실제 문자·푸시 발송과 DB 저장은 하지 않습니다. 새로고침하면 다시 실행됩니다.
          </p>
        </header>
        <Suspense fallback={<p className={styles.loading}>점검 실행 중…</p>}>
          <Results />
        </Suspense>
      </main>
    </AppShell>
  );
}
