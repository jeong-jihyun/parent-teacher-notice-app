import Link from "next/link";
import { Suspense } from "react";
import { eq } from "drizzle-orm";
import * as t from "@/db/schema";
import { requireViewer } from "@/server/viewer";
import { TopBar } from "@/ui";
import c from "./care.module.css";

export const metadata = { title: "돌봄 · 다정한 알림장" };

/** 휴대폰 아래 메뉴 '돌봄': 기관이 켠 출석부·투약의뢰서·귀가동의서 모음 */
async function Body() {
  const v = await requireViewer();
  const [o] = await v.db.select({ f: t.orgs.features }).from(t.orgs).where(eq(t.orgs.id, v.orgId));
  const parent = !!v.child;
  const items = [
    o?.f?.attendance && { href: "/attendance", icon: "✅", title: "출석부", sub: parent ? "결석·지각·조퇴를 선생님께 알려요" : "오늘 출석을 체크해요" },
    o?.f?.medication && { href: "/medication", icon: "💊", title: "투약의뢰서", sub: parent ? "약 먹일 시간과 용량을 서명해서 보내요" : "오늘 받은 투약의뢰서를 확인해요" },
    o?.f?.pickup && { href: "/pickup", icon: "🏠", title: "귀가동의서", sub: parent ? "데려갈 분과 연락처를 서명해서 보내요" : "오늘 받은 귀가동의서를 확인해요" },
  ].filter(Boolean) as { href: string; icon: string; title: string; sub: string }[];
  if (!items.length) return <p className={c.muted}>기관에서 켠 메뉴가 없어요.{v.ctx.kind === "admin" ? " 기관 관리 → ④ 메뉴 켜기·끄기에서 켤 수 있어요." : ""}</p>;
  return (
    <ul className={c.list}>
      {items.map((i) => (
        <li key={i.href}>
          <Link href={i.href} className={c.item} style={{ textDecoration: "none" }}>
            <b style={{ fontSize: 17 }}>{i.icon} {i.title}</b>
            <span className={c.muted}>{i.sub}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function CareHub() {
  return (
    <>
      <TopBar title="돌봄" back="/" />
      <div className={c.page}>
        <Suspense fallback={<div style={{ minHeight: 200 }} />}>
          <Body />
        </Suspense>
      </div>
    </>
  );
}
