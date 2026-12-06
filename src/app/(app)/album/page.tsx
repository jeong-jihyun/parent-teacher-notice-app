import Link from "next/link";
import { Suspense } from "react";
import { and, eq, inArray } from "drizzle-orm";
import * as t from "@/db/schema";
import { listAlbum, quotaOf } from "@/server/media";
import { r2Ready } from "@/server/r2";
import { mediaScopeOf, requireViewer } from "@/server/viewer";
import { AlbumUpload } from "./AlbumUpload";
import a from "./album.module.css";

export const metadata = { title: "앨범 · 다정한 알림장" };

async function Body({ searchParams }: { searchParams: PageProps<"/album">["searchParams"] }) {
  const v = await requireViewer();
  const s = mediaScopeOf(v);
  const sp = await searchParams;
  const cls = typeof sp.c === "string" ? Number(sp.c) : undefined;
  const items = await listAlbum(v.db, s, cls && s.classes.includes(cls) ? cls : undefined);
  const writable = v.classes.filter((c) => v.writable.includes(c.id));
  const quota = s.role === "teacher" ? await quotaOf(v.db, v.orgId) : null;
  const canVideo = s.role === "teacher" && !!quota && r2Ready();
  let kidsByClass: Record<number, { child: string; photoOk: boolean }[]> = {};
  if (writable.length) {
    const rows = await v.db
      .select({ classId: t.children.classId, child: t.children.name, photoOk: t.children.photoOk })
      .from(t.children)
      .where(and(eq(t.children.active, true), inArray(t.children.classId, writable.map((c) => c.id))));
    kidsByClass = rows.reduce<typeof kidsByClass>((m, r) => ({ ...m, [r.classId]: [...(m[r.classId] ?? []), { child: r.child, photoOk: r.photoOk }] }), {});
  }
  return (
    <>
      <div className={a.head}>
        <h1 className={a.title}>앨범</h1>
      </div>
      {v.classes.length > 1 && (
        <nav className={a.chips} aria-label="반 고르기">
          <Link href="/album" className={a.chip} aria-current={!cls || undefined}>전체</Link>
          {v.classes.map((c) => (
            <Link key={c.id} href={`/album?c=${c.id}`} className={a.chip} aria-current={cls === c.id || undefined}>{c.name}</Link>
          ))}
        </nav>
      )}
      {typeof sp.err === "string" && <p className={a.err}>{sp.err}</p>}
      {s.role !== "guardian" && writable.length > 0 && <AlbumUpload classes={writable} kidsByClass={kidsByClass} canVideo={canVideo} quota={quota} />}
      {s.role === "teacher" && !quota && <p className={a.muted}>동영상 저장소는 최고관리자가 지급한 기관에서만 쓸 수 있어요. 사진과 유튜브 링크는 바로 올릴 수 있어요.</p>}
      {!items.length && <p className={a.muted}>아직 앨범에 올라온 사진·영상이 없어요.</p>}
      <div className={a.grid}>
        {items.map((m) => (
          <Link key={m.id} href={`/album/${m.id}`} className={a.tile} aria-label={m.caption ?? (m.kind === "photo" ? "사진" : "영상")}>
            {m.kind === "photo" && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/media/${m.id}`} alt="" loading="lazy" />
            )}
            {m.kind === "video" && (
              <span className={`${a.tile} ${a.videoTile}`}>▶<span className={a.badge}>{Math.floor((m.seconds ?? 0) / 60)}:{String((m.seconds ?? 0) % 60).padStart(2, "0")}</span></span>
            )}
            {m.kind === "youtube" && (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`https://i.ytimg.com/vi/${m.key}/hqdefault.jpg`} alt="" loading="lazy" referrerPolicy="no-referrer" />
                <span className={a.ytBadge}>YouTube</span>
              </>
            )}
          </Link>
        ))}
      </div>
    </>
  );
}

export default function AlbumPage(props: PageProps<"/album">) {
  return (
    <div className={a.page}>
      <Suspense fallback={<div style={{ minHeight: 300 }} />}>
        <Body searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
