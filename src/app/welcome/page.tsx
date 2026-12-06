import Link from "next/link";
import g from "@/app/[org]/guest.module.css";

export const metadata = { title: "다정한 알림장" };

/** 비회원 기본 홈: 앱 소개 */
export default function Welcome() {
  return (
    <div className={g.page}>
      <section className={g.hero}>
        <p className={g.kind}>어린이집 · 유치원 · 학교</p>
        <h1 className={g.name}>다정한 알림장</h1>
        <p className={g.sub}>선생님과 학부모님이 아이의 하루를 함께 나누는 알림장이에요.</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/illust/teacher.png" alt="" />
      </section>
      <section className={g.card}>
        <h2 className={g.h2}>이런 걸 할 수 있어요</h2>
        <p className={g.muted}>📒 알림장·공지 · 📅 일정·식단 · 📝 가정통신문 회신 · 💬 1:1 대화 · 🖼️ 앨범 · 💊 투약의뢰 · 🏠 귀가동의 · ✅ 출석부</p>
      </section>
      <section className={g.card}>
        <h2 className={g.h2}>우리 기관 공지를 보려면</h2>
        <p className={g.muted}>기관에서 받은 전용 주소(예: …vercel.app/haessal)로 들어오면 로그인하지 않아도 공개 공지를 볼 수 있어요.</p>
        <Link className={g.btn} href="/login">로그인</Link>
      </section>
    </div>
  );
}
