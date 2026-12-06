import Link from "next/link";
import { Suspense } from "react";
import { KidFace, Sun, TeacherFace } from "@/features/Illust";
import { DEMO_CHILD, DEMO_CLASS, DEMO_TEACHER, demo, me } from "@/lib/demo";
import { givenName, greeting, relTime } from "@/lib/format";
import { getRole } from "@/lib/role";
import { listNotices } from "@/lib/views";
import { Icon, Logo, NoticeCard } from "@/ui";
import s from "./screens.module.css";

async function Home() {
  const role = await getRole();
  const items = await listNotices(role);
  const recent = items.filter((n) => n.kind === "notice").slice(0, 3);
  const now = new Date();

  if (role === "teacher") {
    const { repo, cls } = await demo();
    const count = (await repo.activeGuardians(cls.id)).length;
    const latest = recent[0];
    return (
      <div className={s.homeInner}>
        <div className={s.homeHead}>
          <Logo />
          <Link href={latest ? `/notices/${latest.id}/reads` : "/notices"} className={s.bell} aria-label="읽음 확인">
            <Icon name="bell" size={26} />
          </Link>
        </div>
        <div className={s.greetRow}>
          <p className={s.greet}>
            {greeting(now)}
            <br />
            {DEMO_TEACHER} 선생님
          </p>
          <Sun />
        </div>
        <div className={s.childSelect}>
          <TeacherFace />
          <span>
            {DEMO_CLASS} · 보호자 {count}명
          </span>
          <span />
        </div>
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
        {recent.map((n) => (
          <NoticeCard key={n.id} href={`/notices/${n.id}`} title={n.title} time={relTime(n.created, now)} kind={n.kind} photo={n.photo} important={n.important} meta={`${n.total}명 중 ${n.read}명 확인`} />
        ))}
        <Link href="/notices/new" className={s.tip}>
          <span className={s.tipIcon} aria-hidden="true">📸</span>
          <span>사진을 올릴 땐 사진 속 아이를 꼭 선택해 주세요. 동의하지 않은 아이가 있으면 게시되지 않아요.</span>
          <Icon name="chevron" size={18} />
        </Link>
      </div>
    );
  }

  const mine = await me();
  const unread = items.filter((n) => n.unread).length;
  return (
    <div className={s.homeInner}>
      <div className={s.homeHead}>
        <Logo />
        <Link href="/notices" className={s.bell} aria-label={`읽지 않은 소식 ${unread}건`}>
          <Icon name="bell" size={26} />
          {unread > 0 && <span className={s.bellBadge}>{unread}</span>}
        </Link>
      </div>
      <div className={s.greetRow}>
        <p className={s.greet}>
          {greeting(now)}
          <br />
          {givenName(DEMO_CHILD)} {mine.name}
        </p>
        <Sun />
      </div>
      <div className={s.childSelect}>
        <KidFace />
        <span>
          {DEMO_CLASS} · {DEMO_CHILD}
        </span>
        <Icon name="down" />
      </div>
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
      {recent.map((n) => (
        <NoticeCard key={n.id} href={`/notices/${n.id}`} title={n.title} time={relTime(n.created, now)} kind={n.kind} photo={n.photo} important={n.important} unread={n.unread} />
      ))}
      <Link href="/notices" className={s.tip}>
        <span className={s.tipIcon} aria-hidden="true">📣</span>
        <span>학부모님, 알림장 확인 후 &lsquo;확인했어요&rsquo; 버튼을 눌러주세요!</span>
        <Icon name="chevron" size={18} />
      </Link>
    </div>
  );
}

export default function HomePage() {
  return (
    <div className={s.home}>
      <Suspense fallback={<div className={s.homeInner}><Logo /></div>}>
        <Home />
      </Suspense>
    </div>
  );
}
