import { Suspense } from "react";
import { Nav } from "@/ui/Nav";
import { ui } from "@/ui";

/** 기관 전용 입구(비회원): 홈 · 공지 · 로그인 탭 */
async function GuestNav({ params }: { params: LayoutProps<"/[org]">["params"] }) {
  const { org } = await params;
  const base = `/${org.toLowerCase()}`;
  return <Nav home={base} tabs={[{ href: base, label: "홈", icon: "home" }, { href: `${base}/notices`, label: "공지", icon: "megaphone" }, { href: `${base}/login`, label: "로그인", icon: "user" }]} />;
}

export default function OrgLayout({ children, params }: LayoutProps<"/[org]">) {
  return (
    <div className={ui.shell}>
      <Suspense fallback={<nav className={ui.nav} aria-hidden="true" />}>
        <GuestNav params={params} />
      </Suspense>
      <main className={ui.main}>{children}</main>
    </div>
  );
}
