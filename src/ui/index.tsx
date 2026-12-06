import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon";
import s from "./ui.module.css";

export { Icon } from "./Icon";
export { Logo, LogoMark } from "./Logo";

/** 화면 상단 바: 뒤로 · 제목 · 오른쪽 동작 */
export function TopBar({ title, back, right }: { title: string; back?: string; right?: ReactNode }) {
  return (
    <header className={s.topBar}>
      {back ? (
        <Link href={back} className={s.iconBtn} aria-label="뒤로">
          <Icon name="back" />
        </Link>
      ) : (
        <span className={s.iconSlot} />
      )}
      <h1 className={s.topTitle}>{title}</h1>
      <span className={s.iconSlot}>{right}</span>
    </header>
  );
}

/** 알림장 썸네일: 사진이 있으면 사진, 없으면 제목·종류에 맞는 일러스트 */
export function Thumb({ title, kind, photo }: { title: string; kind: "notice" | "announcement"; photo?: string | null }) {
  const src =
    photo ??
    (kind === "announcement" ? "/illust/thumb-announce.png" : /식단|급식|간식/.test(title) ? "/illust/thumb-meal.png" : /준비물/.test(title) ? "/illust/thumb-prep.png" : "/illust/thumb-notice.png");
  // eslint-disable-next-line @next/next/no-img-element
  return <img className={s.thumb} src={src} alt="" loading="lazy" />;
}

export function NoticeCard({ href, title, time, kind, photo, unread, meta, active, preview, important }: { href: string; title: string; time: string; kind: "notice" | "announcement"; photo?: string | null; unread?: boolean; meta?: ReactNode; active?: boolean; preview?: string; important?: boolean }) {
  return (
    <Link href={href} className={s.noticeCard} aria-current={active ? "page" : undefined}>
      <Thumb title={title} kind={kind} photo={photo} />
      <span className={s.noticeText}>
        <span className={s.noticeTitle}>
          {important && <span className={s.must}>필독</span>}
          <span className={s.titleText}>{title}</span>
          {unread && <span className={s.newDot} aria-label="새 소식">N</span>}
        </span>
        {preview && <span className={s.preview}>{preview}</span>}
        <span className={s.noticeTime}>{time}</span>
        {meta && <span className={s.noticeMeta}>{meta}</span>}
      </span>
      <Icon name="chevron" size={18} />
    </Link>
  );
}

export function Pill({ tone, children }: { tone: "done" | "pending" | "danger" | "info"; children: ReactNode }) {
  return <span className={`${s.pill} ${s[`pill_${tone}`]}`}>{children}</span>;
}

const AVATAR_COLORS = [
  ["#fde3ea", "#e0577d"], ["#e2ecff", "#3e6fd8"], ["#f0e6ff", "#8a5cd8"], ["#ddf5ec", "#21946e"],
  ["#ffe9d9", "#e07a2e"], ["#d9f4f3", "#12868a"], ["#fff3cc", "#b98900"],
];

export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  const ch = name.trim()[0] ?? "?";
  const [bg, fg] = AVATAR_COLORS[ch.charCodeAt(0) % AVATAR_COLORS.length];
  return (
    <span className={s.avatar} style={{ width: size, height: size, background: fg, color: "#fff", boxShadow: `0 0 0 4px ${bg}` }} aria-hidden="true">
      {ch}
    </span>
  );
}

export function ButtonLink({ href, icon, children, variant = "primary" }: { href: string; icon?: IconName; children: ReactNode; variant?: "primary" | "soft" }) {
  return (
    <Link href={href} className={`${s.btn} ${variant === "soft" ? s.btnSoft : ""}`}>
      {icon && <Icon name={icon} size={20} />}
      {children}
    </Link>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={`${s.card} ${className ?? ""}`}>{children}</section>;
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className={s.empty}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/illust/empty.png" alt="" width={240} height={122} style={{ borderRadius: 20 }} />
      <p className={s.emptyTitle}>{title}</p>
      {children && <p className={s.emptyText}>{children}</p>}
    </div>
  );
}

export const ui = s;
