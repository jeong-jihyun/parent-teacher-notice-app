import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { KidFace, Sun, TeacherFace } from "@/features/Illust";
import { DEMO_CHILD, DEMO_CLASS, DEMO_TEACHER, demo, me } from "@/lib/demo";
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
function HomeFrame(props: { bell: ReactNode; who: string; select: ReactNode; banner: ReactNode; recent: ReactNode; announcements: ListItem[]; tip: ReactNode }) {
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
          {props.tip}
        </aside>
      </div>
    </div>
  );
}

async function Home() {
  const role = await getRole();
  const items = await listNotices(role);
  const recent = items.filter((n) => n.kind === "notice").slice(0, 3);
  const announcements = items.filter((n) => n.kind === "announcement");
  const now = new Date();

  if (role === "teacher") {
    const { repo, cls } = await demo();
    const count = (await repo.activeGuardians(cls.id)).length;
    const latest = recent[0];
    return (
      <HomeFrame
        who={`${DEMO_TEACHER} 선생님`}
        bell={
          <Link href={latest ? `/notices/${latest.id}/reads` : "/notices"} className={s.bell} aria-label="읽음 확인">
            <Icon name="bell" size={26} />
          </Link>
        }
        select={
          <div className={s.childSelect}>
            <TeacherFace />
            <span>
              {DEMO_CLASS} · 보호자 {count}명
            </span>
            <span />
          </div>
        }
        banner={
          <Link href="/notices/new" className={s.banner}>
            <span className={s.bannerIcon}>
              <Icon name="pencil" size={26} />
            </span>
            <span className={s.bannerText}>
              <span className={s.bannerSmall}>오늘의 알림장</span>
              <span className={s.bannerBig}>알림장 쓰기</span>
            </span>
            <Icon name="chevron" />
          </Link>
        }
        recent={recent.map((n) => (
          <NoticeCard key={n.id} href={`/notices/${n.id}`} title={n.title} time={relTime(n.created, now)} kind={n.kind} photo={n.photo} important={n.important} meta={`${n.total}명 중 ${n.read}명 확인`} />
        ))}
        announcements={announcements}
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

  const mine = await me();
  const unread = items.filter((n) => n.unread).length;
  return (
    <HomeFrame
      who={`${givenName(DEMO_CHILD)} ${mine.name}`}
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
            {DEMO_CLASS} · {DEMO_CHILD}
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
