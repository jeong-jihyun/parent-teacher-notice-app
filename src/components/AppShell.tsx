import type { ReactNode } from "react";
import styles from "./AppShell.module.css";

const TABS = [
  { key: "home", label: "홈", icon: "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" },
  { key: "notices", label: "알림장", icon: "M5 4h11l3 3v13H5zM8 10h8M8 14h8M8 18h5" },
  { key: "announcements", label: "공지", icon: "M4 10v4h3l6 4V6L7 10zM17 9a4 4 0 0 1 0 6" },
  { key: "reads", label: "읽음", icon: "M4 12l5 5L20 6" },
  { key: "my", label: "MY", icon: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0" },
];

/**
 * 앱 공통 틀.
 * - 600px 미만(휴대폰·폴드 접은 화면): 하단 탭
 * - 600px 이상(폴드 펼친 화면·태블릿·데스크톱): 왼쪽 세로 메뉴
 */
export function AppShell({ active = "home", children }: { active?: string; children: ReactNode }) {
  return (
    <div className={styles.shell}>
      <nav className={styles.nav} aria-label="주 메뉴 (자리표시)">
        <p className={styles.brand}>
          다정한 알림장 <span className={styles.badge}>가칭</span>
        </p>
        <ul className={styles.tabs}>
          {TABS.map((t) => (
            <li key={t.key}>
              <span className={styles.tab} aria-current={t.key === active ? "page" : undefined}>
                <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                  <path d={t.icon} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span>{t.label}</span>
              </span>
            </li>
          ))}
        </ul>
      </nav>
      <div className={styles.content}>{children}</div>
    </div>
  );
}
