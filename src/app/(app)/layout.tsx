import { Suspense } from "react";
import { eq } from "drizzle-orm";
import * as t from "@/db/schema";
import { Nav, type Tab } from "@/ui/Nav";
import { getViewer } from "@/server/viewer";
import { ui } from "@/ui";

/** 기관이 켠 메뉴(투약의뢰서·귀가동의서·출석부)를 왼쪽 메뉴에 더한다 */
async function AppNav() {
  const v = await getViewer();
  let extra: Tab[] = [];
  if (v) {
    const [o] = await v.db.select({ f: t.orgs.features }).from(t.orgs).where(eq(t.orgs.id, v.orgId));
    extra = [
      o?.f?.attendance && { href: "/attendance", label: "출석부", icon: "check" },
      o?.f?.medication && { href: "/medication", label: "투약", icon: "shield" },
      o?.f?.pickup && { href: "/pickup", label: "귀가", icon: "users" },
    ].filter(Boolean) as Tab[];
  }
  return <Nav extra={extra} mobileExtra={extra.length ? { href: "/care", label: "돌봄", icon: "shield" } : undefined} />;
}

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className={ui.shell}>
      <Suspense fallback={<nav className={ui.nav} aria-hidden="true" />}>
        <AppNav />
      </Suspense>
      <main className={ui.main}>{children}</main>
    </div>
  );
}
