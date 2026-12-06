import { asTeacher } from "@/lib/format";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { KidFace, Sun } from "@/features/Illust";
import { StaffAvatar } from "@/features/Avatar";
import { getUser, requireViewer, scopeOf } from "@/server/viewer";
import { redirect } from "next/navigation";
import { eventsBetween } from "@/server/calendar";
import { todayKst } from "@/server/orgs";
import { isClosed, listLetters } from "@/server/letters";
import { dmInbox, unreadByChild } from "@/server/dm";
import { dmScopeOf } from "@/server/viewer";
import { and, eq, inArray } from "drizzle-orm";
import * as t from "@/db/schema";
import { givenName, greeting, relTime } from "@/lib/format";
import { getRole } from "@/lib/role";
import { listNotices, type ListItem } from "@/lib/views";
import { Icon, Logo, NoticeCard } from "@/ui";
import s from "./screens.module.css";

/**
 * 홈 배치
 * - 휴대폰·폴드: 컨셉 이미지처럼 한 줄로 쌓음
 * - PC(1024px~): 위쪽 인사·바로가기 한 줄, 아래 알림장(왼쪽) + 공지·안내(오른쪽)
 */
function HomeFrame(props: { bell: ReactNode; who: string; select: ReactNode; banner: ReactNode; recent: ReactNode; announcements: ListItem[]; tip: ReactNode; letters?: ReactNode }) {
  const now = new Date();
  return (
    <div className={s.homeInner}>
      <div className={s.homeHead}>
        <Logo />
        {props.bell}
      </div>
      <section className={s.hero}>
        <div className={s.greetRow}>
          <p className={s.greet}>
            {greeting(now)}
            <br />
            {props.who}
          </p>
          <Sun />
        </div>
        <div className={s.heroActions}>
          {props.select}
          {props.banner}
        </div>
      </section>
      <div className={s.homeCols}>
        <section className={s.homeMain} aria-label="최근 알림장">
          <div className={`${s.homeSectionHead} ${s.desktopOnly}`}>
            <h2 className={s.sectionTitle}>최근 알림장</h2>
            <Link href="/notices" className={s.more}>
              전체보기 <Icon name="chevron" size={16} />
            </Link>
          </div>
          {props.recent}
        </section>
        <aside className={s.homeSide}>
          <section className={`${s.homeMain} ${s.desktopOnly}`} aria-label="공지">
            <div className={s.homeSectionHead}>
              <h2 className={s.sectionTitle}>공지</h2>
              <Link href="/announcements" className={s.more}>
                전체보기 <Icon name="chevron" size={16} />
              </Link>
            </div>
            {props.announcements.slice(0, 3).map((n) => (
              <NoticeCard key={n.id} href={`/announcements/${n.id}`} title={n.title} time={relTime(n.created, now)} kind={n.kind} important={n.important} />
            ))}
          </section>
          {props.letters}
          {props.tip}
        </aside>
      </div>
    </div>
  );
}

async function Home() {
  if (!(await getUser())) redirect("/welcome"); // 비회원 홈은 소개 화면
  const role = await getRole();
  const items = await listNotices(role);
  const recent = items.filter((n) => n.kind === "notice").slice(0, 3);
  const announcements = items.filter((n) => n.kind === "announcement");
  const now = new Date();

  const v = await requireViewer();
  const open = (await listLetters(v.db, scopeOf(v))).filter((l) => !isClosed(l));
  let need = open.length;
  if (v.child && open.length) {
    const done = await v.db
      .select({ id: t.letterReplies.letterId })
      .from(t.letterReplies)
      .where(and(eq(t.letterReplies.childId, v.child.id), inArray(t.letterReplies.letterId, open.map((l) => l.id))));
    need = open.length - done.length;
  }
  const dmUnread = v.child
    ? ((await unreadByChild(v.db, v.userId, [v.child.id])).get(v.child.id) ?? 0)
    : (await dmInbox(v.db, dmScopeOf(v))).reduce((n, k) => n + k.unread, 0);
  const today = todayKst();
  const until = new Date(Date.parse(`${today}T00:00:00Z`) + 60 * 86400000).toISOString().slice(0, 10);
  const major = (await eventsBetween(v.db, scopeOf(v), today, until)).find((e) => e.kind === "major" && e.endsOn >= today);
  const dday = major ? Math.round((Date.parse(`${major.startsOn}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000) : 0;
  const feats = (await v.db.select({ f: t.orgs.features }).from(t.orgs).where(eq(t.orgs.id, v.orgId)))[0]?.f;
  const careLinks = [
    feats?.attendance && { href: "/attendance", icon: "✅", text: v.child ? "결석·지각·조퇴 알리기" : "출석부 쓰기" },
    feats?.medication && { href: "/medication", icon: "💊", text: v.child ? "투약의뢰서 쓰기" : "오늘 투약의뢰서 확인" },
    feats?.pickup && { href: "/pickup", icon: "🏠", text: v.child ? "귀가동의서 쓰기" : "오늘 귀가동의서 확인" },
  ].filter(Boolean) as { href: string; icon: string; text: string }[];
  const letters = (
    <>
    {careLinks.map((l) => (
      <Link key={l.href} href={l.href} className={s.tip}>
        <span className={s.tipIcon} aria-hidden="true">{l.icon}</span>
        <span>{l.text}</span>
        <Icon name="chevron" size={18} />
      </Link>
    ))}
    {major && (
      <Link href={`/calendar?d=${major.startsOn < today ? today : major.startsOn}`} className={s.tip} style={{ background: "#fff4d9" }}>
        <span className={s.tipIcon} aria-hidden="true">★</span>
        <span>다가오는 행사: <b>{major.title}</b> · {Number(major.startsOn.slice(5, 7))}/{Number(major.startsOn.slice(8))}{major.time ? ` ${major.time}` : ""} {dday > 0 ? `(D-${dday})` : "(오늘)"}</span>
        <Icon name="chevron" size={18} />
      </Link>
    )}
    <Link href="/messages" className={s.tip}>
      <span className={s.tipIcon} aria-hidden="true">💬</span>
      <span>{dmUnread > 0 ? `1:1 대화에 새 글 ${dmUnread}개가 있어요.` : v.child ? "선생님께 1:1로 문의하기" : "보호자와 1:1 대화(개별 알림장)"}</span>
      <Icon name="chevron" size={18} />
    </Link>
    <Link href="/album" className={s.tip}>
      <span className={s.tipIcon} aria-hidden="true">🖼️</span>
      <span>{v.child ? "우리 반 앨범 보기" : "반 앨범(사진·동영상) 올리기·보기"}</span>
      <Icon name="chevron" size={18} />
    </Link>
    <Link href="/letters" className={s.tip}>
      <span className={s.tipIcon} aria-hidden="true">📝</span>
      <span>{v.child ? (need > 0 ? `회신이 필요한 가정통신문 ${need}건이 있어요.` : "가정통신문 회신을 모두 마쳤어요.") : `진행 중인 가정통신문 ${need}건 · 회신 현황 보기`}</span>
      <Icon name="chevron" size={18} />
    </Link>
    </>
  );
  if (role === "teacher") {
    const mine = v.classes.filter((c) => v.writable.includes(c.id));
    const scope = mine.length === 1 ? mine[0].name : mine.length ? `담당 ${mine.length}개 반` : v.orgName;
    const latest = recent[0];
    return (
      <HomeFrame
        who={v.ctx.kind === "admin" ? `${v.orgName} 관리자` : `${asTeacher(v.teacherName)}`}
        bell={
          <Link href={latest ? `/notices/${latest.id}/reads` : "/notices"} className={s.bell} aria-label="읽음 확인">
            <Icon name="bell" size={26} />
          </Link>
        }
        select={
          <div className={s.childSelect}>
            <StaffAvatar userId={v.userId} photoKey={v.photoKey} />
            <span>
              {scope}
            </span>
            <span />
          </div>
        }
        banner={
          <Link href={v.ctx.kind === "admin" && !mine.length ? "/admin" : "/notices/new"} className={s.banner}>
            <span className={s.bannerIcon}>
              <Icon name="pencil" size={26} />
            </span>
            <span className={s.bannerText}>
              <span className={s.bannerSmall}>오늘의 알림장</span>
              <span className={s.bannerBig}>{v.classes.length ? "알림장 쓰기" : "반부터 만들어 주세요"}</span>
            </span>
            <Icon name="chevron" />
          </Link>
        }
        recent={recent.map((n) => (
          <NoticeCard key={n.id} href={`/notices/${n.id}`} title={n.title} time={relTime(n.created, now)} kind={n.kind} photo={n.photo} important={n.important} meta={`${n.total}명 중 ${n.read}명 확인`} />
        ))}
        announcements={announcements}
        letters={letters}
        tip={
          <Link href="/notices/new" className={s.tip}>
            <span className={s.tipIcon} aria-hidden="true">📸</span>
            <span>사진을 올릴 땐 사진 속 아이를 꼭 선택해 주세요. 동의하지 않은 아이가 있으면 게시되지 않아요.</span>
            <Icon name="chevron" size={18} />
          </Link>
        }
      />
    );
  }

  const child = v.child!;
  const unread = items.filter((n) => n.unread).length;
  return (
    <HomeFrame
      who={`${givenName(child.name)} ${child.guardianTitle}`}
      bell={
        <Link href="/notices" className={s.bell} aria-label={`읽지 않은 소식 ${unread}건`}>
          <Icon name="bell" size={26} />
          {unread > 0 && <span className={s.bellBadge}>{unread}</span>}
        </Link>
      }
      select={
        <div className={s.childSelect}>
          <KidFace />
          <span>
            {v.classes[0].name} · {child.name}
          </span>
          <Icon name="down" />
        </div>
      }
      banner={
        <Link href="/notices" className={s.banner}>
          <span className={s.bannerIcon}>
            <Icon name="calendar" size={26} />
          </span>
          <span className={s.bannerText}>
            <span className={s.bannerSmall}>오늘의 알림장</span>
            <span className={s.bannerBig}>{unread > 0 ? `읽지 않은 소식 ${unread}건` : "모두 확인했어요"}</span>
          </span>
          <Icon name="chevron" />
        </Link>
      }
      recent={recent.map((n) => (
        <NoticeCard key={n.id} href={`/notices/${n.id}`} title={n.title} time={relTime(n.created, now)} kind={n.kind} photo={n.photo} important={n.important} unread={n.unread} />
      ))}
      announcements={announcements}
      letters={letters}
      tip={
        <Link href="/notices" className={s.tip}>
          <span className={s.tipIcon} aria-hidden="true">📣</span>
          <span>학부모님, 알림장 확인 후 &lsquo;확인했어요&rsquo; 버튼을 눌러주세요!</span>
          <Icon name="chevron" size={18} />
        </Link>
      }
    />
  );
}

export default function HomePage() {
  return (
    <div className={s.home}>
      <Suspense
        fallback={
          <div className={s.homeInner}>
            <Logo />
          </div>
        }
      >
        <Home />
      </Suspense>
    </div>
  );
}
