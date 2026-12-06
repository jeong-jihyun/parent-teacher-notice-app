import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import s from "@/app/(app)/screens.module.css";
import { getRole } from "@/lib/role";
import { listNotices } from "@/lib/views";
import { Empty } from "@/ui";
import { NoticeDetail } from "./NoticeDetail";
import { NoticeList } from "./NoticeList";
import { WriteFab } from "./WriteFab";

async function Pane({ kind, base, title, aside }: { kind: "notice" | "announcement"; base: string; title: string; aside?: boolean }) {
  const role = await getRole();
  const items = await listNotices(role, kind);
  return (
    <>
      <div className={s.listHead}>
        <h1 className={s.listTitle}>{title}</h1>
        <span style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          {kind === "notice" && <Link href="/album" className={s.lettersLink}>앨범 →</Link>}
          <Link href={kind === "announcement" ? "/letters" : "/messages"} className={s.lettersLink}>
            {kind === "announcement" ? "가정통신문 →" : "1:1 대화 →"}
          </Link>
        </span>
      </div>
      <div className={s.listBody}>
        <NoticeList items={items} base={base} role={role} aside={aside} />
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
          <Pane kind={kind} base={base} title={title} aside />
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

/** 넓은 화면에서 오른쪽 칸에 가장 최근 글을 바로 펼쳐 둔다(메일 앱 방식) */
async function Latest({ kind, base, title }: { kind: "notice" | "announcement"; base: string; title: string }) {
  const role = await getRole();
  const [first] = await listNotices(role, kind);
  if (!first) return <Empty title={`아직 ${title}이 없어요`}>새로운 소식이 오면 알려드릴게요!</Empty>;
  return <NoticeDetail id={first.id} back={base} title={`${title} 상세`} />;
}

/** 목록 페이지 본문: 휴대폰은 목록, 넓은 화면은 최근 글 */
export function ListPage({ kind, base, title }: { kind: "notice" | "announcement"; base: string; title: string }) {
  return (
    <>
      <div className={s.listOnlyMobile}>
        <Suspense>
          <Pane kind={kind} base={base} title={title} />
        </Suspense>
      </div>
      <div className={s.wideOnly}>
        <Suspense>
          <Latest kind={kind} base={base} title={title} />
        </Suspense>
      </div>
    </>
  );
}
