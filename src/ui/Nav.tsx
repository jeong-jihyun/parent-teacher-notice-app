"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "./Icon";
import { LogoMark } from "./Logo";
import s from "./ui.module.css";

export type Tab = { href: string; label: string; icon: IconName };
const TABS: Tab[] = [
  { href: "/", label: "홈", icon: "home" },
  { href: "/notices", label: "알림장", icon: "book" },
  { href: "/announcements", label: "공지", icon: "megaphone" },
  { href: "/calendar", label: "일정", icon: "calendar" },
  { href: "/my", label: "마이", icon: "user" },
];

/** 앱 아래 메뉴. 비회원 화면은 tabs·home을 넘겨 같은 모양으로 쓴다(첫 탭은 그 주소와 똑같을 때만 켜짐). */
export function Nav({ tabs = TABS, home = "/" }: { tabs?: Tab[]; home?: string }) {
  const path = usePathname();
  const active = (href: string) => (href === home ? path === home : path.startsWith(href));
  return (
    <nav className={s.nav} aria-label="주 메뉴">
      <Link href={home} className={s.navLogo} aria-label="다정한 알림장 홈">
        <LogoMark size={34} />
        <span className={s.navLogoText}>다정한 알림장</span>
      </Link>
      <ul className={s.navList} style={{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }}>
        {tabs.map((t) => (
          <li key={t.href}>
            <Link href={t.href} className={s.navItem} aria-current={active(t.href) ? "page" : undefined}>
              <Icon name={t.icon} size={24} />
              <span>{t.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
