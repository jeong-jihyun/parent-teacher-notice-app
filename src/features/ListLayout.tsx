import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import s from "@/app/(app)/screens.module.css";
import { getRole } from "@/lib/role";
import { listNotices } from "@/lib/views";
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
        <NoticeList items={items} base={base} role={role} aside={aside} empty={kind === "announcement" ? "아직 공지가 없어요" : "아직 알림장이 없어요"} />
      </div>
    </>
  );
}

async function WriteButton({ kind }: { kind: "notice" | "announcement" }) {
  if ((await getRole()) !== "teacher") return null;
  return <WriteFab className={s.fab} kind={kind} />;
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
      <Suspense>
        <WriteButton kind={kind} />
      </Suspense>
    </div>
  );
}

/** 넓은 화면에서 오른쪽 칸에 가장 최근 글을 바로 펼쳐 둔다(메일 앱 방식) */
async function Latest({ kind, base, title }: { kind: "notice" | "announcement"; base: string; title: string }) {
  const role = await getRole();
  const [first] = await listNotices(role, kind);
  // 글이 없으면 왼쪽 목록에 이미 안내가 있으니 오른쪽은 짧은 안내만
  if (!first) return <p style={{ padding: 32, color: "var(--muted)", textAlign: "center" }}>{role === "teacher" ? `‘${kind === "announcement" ? "공지" : "알림장"} 쓰기’ 버튼으로 첫 글을 올리면 여기에 펼쳐져요.` : `${kind === "announcement" ? "공지가" : "알림장이"} 올라오면 여기에 펼쳐져요.`}</p>;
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
