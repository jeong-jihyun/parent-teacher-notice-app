import { Suspense, type ReactNode } from "react";
import s from "@/app/(app)/screens.module.css";
import { getRole } from "@/lib/role";
import { listNotices } from "@/lib/views";
import { NoticeList } from "./NoticeList";
import { WriteFab } from "./WriteFab";

async function Pane({ kind, base, title }: { kind: "notice" | "announcement"; base: string; title: string }) {
  const role = await getRole();
  const items = await listNotices(role, kind);
  return (
    <>
      <div className={s.listHead}>
        <h1 className={s.listTitle}>{title}</h1>
      </div>
      <div className={s.listBody}>
        <NoticeList items={items} base={base} role={role} />
      </div>
    </>
  );
}

async function WriteButton() {
  if ((await getRole()) !== "teacher") return null;
  return <WriteFab className={s.fab} />;
}

/** 알림장·공지 공통 틀: 휴대폰은 한 화면씩, 520px 이상은 목록(왼쪽) + 내용(오른쪽) */
export function ListLayout({ kind, base, title, children }: { kind: "notice" | "announcement"; base: string; title: string; children: ReactNode }) {
  return (
    <div className={s.split}>
      <aside className={s.listPane} aria-label={`${title} 목록`}>
        <Suspense>
          <Pane kind={kind} base={base} title={title} />
        </Suspense>
      </aside>
      <div className={s.detailPane}>{children}</div>
      {kind === "notice" && (
        <Suspense>
          <WriteButton />
        </Suspense>
      )}
    </div>
  );
}

/** 목록 페이지 본문: 휴대폰은 목록, 넓은 화면은 안내 문구 */
export function ListPage({ kind, base, title }: { kind: "notice" | "announcement"; base: string; title: string }) {
  return (
    <>
      <div className={s.listOnlyMobile}>
        <Suspense>
          <Pane kind={kind} base={base} title={title} />
        </Suspense>
      </div>
      <div className={s.placeholder}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/illust/empty.png" alt="" width={280} height={143} style={{ borderRadius: 20, margin: "0 auto" }} />
        <p style={{ fontWeight: 700, color: "var(--navy)" }}>왼쪽에서 {title}을 골라 주세요</p>
      </div>
    </>
  );
}
