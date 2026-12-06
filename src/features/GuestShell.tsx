import { Suspense, type ReactNode } from "react";
import { Nav } from "@/ui/Nav";
import { ui } from "@/ui";

/** 비회원 기본 화면: 홈(소개) · 로그인 탭 */
export function GuestShell({ children }: { children: ReactNode }) {
  return (
    <div className={ui.shell}>
      <Suspense fallback={<nav className={ui.nav} aria-hidden="true" />}>
        <Nav home="/welcome" tabs={[{ href: "/welcome", label: "홈", icon: "home" }, { href: "/login", label: "로그인", icon: "user" }]} />
      </Suspense>
      <main className={ui.main}>{children}</main>
    </div>
  );
}
