import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { getMembership } from "@/server/orgs";
import { getUser } from "@/server/viewer";
import { noticeMail, noticeSms, smsBytes, SMS_LIMIT, verifyMail, verifySms } from "@/server/send/templates";
import { Logo } from "@/ui/Logo";
import p from "@/ui/panel.module.css";

export const metadata = { title: "메일·문자 템플릿 · 다정한 알림장" };

function Phone({ text }: { text: string }) {
  const bytes = smsBytes(text);
  return (
    <div style={{ background: "#f1f3f6", borderRadius: 24, padding: 16, maxWidth: 320 }}>
      <div style={{ background: "#fff", borderRadius: "18px 18px 18px 4px", padding: "12px 14px", whiteSpace: "pre-wrap", fontSize: 14, lineHeight: 1.6, color: "#22304a", boxShadow: "0 1px 2px rgba(0,0,0,.06)" }}>{text}</div>
      <p className={p.muted} style={{ marginTop: 8 }}>{bytes}바이트 · {bytes <= SMS_LIMIT ? "단문(SMS)" : "장문(LMS)"}</p>
    </div>
  );
}

async function Body() {
  const u = await getUser();
  if (!u) redirect("/login?next=/operator/templates");
  if (!(await getMembership(getDb(), u.id)).isOperator) return <p className={p.err}>최고관리자만 볼 수 있는 화면이에요.</p>;
  const v = verifyMail("482915");
  const n = noticeMail({ orgName: "새누리 어린이집", className: "햇살반", title: "숲 체험 활동 안내", preview: "오늘은 아이들과 함께 숲 체험 활동을 진행합니다. 물통과 모자를 챙겨 주세요.", link: "https://parent-teacher-notice-app.vercel.app/n/예시", important: true });
  return (
    <div className={p.grid}>
      <section className={p.card}>
        <h2 className={p.h2}>메일 · 인증번호</h2>
        <p className={p.muted}>제목: {v.subject}</p>
        <iframe title="인증번호 메일 미리보기" srcDoc={v.html} sandbox="" style={{ width: "100%", height: 560, border: "1px solid var(--line)", borderRadius: 16 }} />
      </section>
      <section className={p.card}>
        <h2 className={p.h2}>메일 · 알림장 도착 안내</h2>
        <p className={p.muted}>제목: {n.subject} (보호자 발송은 아직 꺼져 있어요)</p>
        <iframe title="알림장 메일 미리보기" srcDoc={n.html} sandbox="" style={{ width: "100%", height: 560, border: "1px solid var(--line)", borderRadius: 16 }} />
      </section>
      <section className={p.card}>
        <h2 className={p.h2}>문자 · 인증번호</h2>
        <Phone text={verifySms("482915")} />
      </section>
      <section className={p.card}>
        <h2 className={p.h2}>문자 · 알림장 도착 안내</h2>
        <Phone text={noticeSms({ className: "햇살반", title: "숲 체험 활동 안내 및 준비물 안내드립니다", link: "https://dajeong.kr/n/aB3dE5", important: true })} />
        <p className={p.muted}>제목이 길면 단문(90바이트)에 맞게 자동으로 줄여요.</p>
      </section>
    </div>
  );
}

export default function TemplatesPage() {
  return (
    <main className={p.page}>
      <div className={p.inner}>
        <div className={p.head}>
          <Logo />
          <Link className={p.back} href="/operator">← 최고관리자 화면</Link>
        </div>
        <h1 className={p.h1}>메일·문자 템플릿 미리보기</h1>
        <Suspense>
          <Body />
        </Suspense>
      </div>
    </main>
  );
}
