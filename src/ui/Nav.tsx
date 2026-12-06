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
export function Nav({ tabs = TABS, home = "/", extra = [], mobileExtra }: { tabs?: Tab[]; home?: string; extra?: Tab[]; mobileExtra?: Tab }) {
  const path = usePathname();
  const active = (href: string) => (href === home ? path === home : path.startsWith(href));
  return (
    <nav className={s.nav} aria-label="주 메뉴">
      <Link href={home} className={s.navLogo} aria-label="다정한 알림장 홈">
        <LogoMark size={34} />
        <span className={s.navLogoText}>다정한 알림장</span>
      </Link>
      <ul className={s.navList} style={{ "--tabs": tabs.length + (mobileExtra ? 1 : 0) } as React.CSSProperties}>
        {tabs.map((t) => (
          <li key={t.href}>
            <Link href={t.href} className={s.navItem} aria-current={active(t.href) ? "page" : undefined}>
              <Icon name={t.icon} size={24} />
              <span>{t.label}</span>
            </Link>
          </li>
        ))}
        {/* 휴대폰 아래 메뉴에만: 켠 메뉴 모음(돌봄) */}
        {mobileExtra && (
          <li className={s.navMobileOnly}>
            <Link href={mobileExtra.href} className={s.navItem} aria-current={active(mobileExtra.href) || ["/attendance", "/medication", "/pickup"].some((h) => path.startsWith(h)) ? "page" : undefined}>
              <Icon name={mobileExtra.icon} size={24} />
              <span>{mobileExtra.label}</span>
            </Link>
          </li>
        )}
        {/* 기관이 켠 메뉴(투약·귀가·출석): 넓은 화면 왼쪽 메뉴에만. 휴대폰은 홈 카드로 들어간다 */}
        {extra.map((t, i) => (
          <li key={t.href} className={`${s.navExtra} ${i === 0 ? s.navExtraFirst : ""}`}>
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
