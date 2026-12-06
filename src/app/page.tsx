import { CURRENT_STAGE, STAGES, progress } from "@/lib/stages";

const TABS = ["홈", "알림장", "공지", "읽음", "MY"];

export default function Home() {
  const p = progress();
  return (
    <main
      style={{
        maxWidth: 480,
        margin: "0 auto",
        minHeight: "100dvh",
        background: "var(--color-surface)",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <header style={{ padding: "24px 20px 8px" }}>
        <p style={{ fontSize: 12, color: "var(--color-muted)" }}>가칭 · 개발 미리보기</p>
        <h1 style={{ fontSize: 24, lineHeight: "32px", color: "var(--color-ink)" }}>다정한 알림장</h1>
      </header>

      <section style={{ padding: "8px 20px 24px", flex: 1 }}>
        <div
          style={{
            background: "var(--color-mint)",
            borderRadius: 20,
            padding: 20,
            marginBottom: 16,
          }}
        >
          <p style={{ fontSize: 12, color: "var(--color-muted)" }}>현재 단계</p>
          <p style={{ fontSize: 18, fontWeight: 600 }}>
            {CURRENT_STAGE}단계 · {p.done}/{p.total} 완료 ({p.percent}%)
          </p>
          <div
            role="progressbar"
            aria-valuenow={p.percent}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="전체 진행률"
            style={{ height: 8, background: "#fff", borderRadius: 4, marginTop: 12, overflow: "hidden" }}
          >
            <div style={{ width: `${p.percent}%`, height: "100%", background: "var(--color-blue)" }} />
          </div>
        </div>

        <ol style={{ listStyle: "none", display: "grid", gap: 8 }}>
          {STAGES.map((s) => (
            <li
              key={s.no}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                minHeight: 44,
                padding: "10px 16px",
                border: "1px solid #e5e9f2",
                borderRadius: 14,
              }}
            >
              <span>
                {s.no}. {s.title}
              </span>
              <span style={{ fontSize: 12, color: s.done ? "var(--color-ink)" : "var(--color-muted)" }}>
                {s.done ? "✓ 완료" : "예정"}
              </span>
            </li>
          ))}
        </ol>

        <p style={{ fontSize: 12, color: "var(--color-muted)", marginTop: 16 }}>
          실제 문자·푸시 발송은 하지 않습니다. 화면의 이름·데이터는 모두 가짜입니다.
        </p>
      </section>

      <nav
        aria-label="하단 탭 (자리표시)"
        style={{
          position: "sticky",
          bottom: 0,
          display: "grid",
          gridTemplateColumns: "repeat(5, 1fr)",
          borderTop: "1px solid #e5e9f2",
          background: "var(--color-surface)",
          paddingBottom: "env(safe-area-inset-bottom)",
        }}
      >
        {TABS.map((t, i) => (
          <span
            key={t}
            aria-current={i === 0 ? "page" : undefined}
            style={{
              minHeight: 56,
              display: "grid",
              placeItems: "center",
              fontSize: 12,
              color: i === 0 ? "var(--color-blue)" : "var(--color-muted)",
            }}
          >
            {t}
          </span>
        ))}
      </nav>
    </main>
  );
}
