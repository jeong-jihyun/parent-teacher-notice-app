import { Suspense } from "react";
import { Nav } from "@/ui/Nav";
import { ui } from "@/ui";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className={ui.shell}>
      <Suspense fallback={<nav className={ui.nav} aria-hidden="true" />}>
        <Nav />
      </Suspense>
      <main className={ui.main}>{children}</main>
    </div>
  );
}
