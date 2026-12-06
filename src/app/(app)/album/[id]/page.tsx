import { notFound } from "next/navigation";
import { Suspense } from "react";
import { longDate } from "@/lib/format";
import { mediaFor } from "@/server/media";
import { mediaScopeOf, requireViewer } from "@/server/viewer";
import { TopBar } from "@/ui";
import { deleteMediaAction } from "../actions";
import a from "../album.module.css";

async function Body({ params }: { params: PageProps<"/album/[id]">["params"] }) {
  const id = Number((await params).id);
  const v = await requireViewer();
  const s = mediaScopeOf(v);
  const m = Number.isInteger(id) ? await mediaFor(v.db, s, id) : null;
  if (!m) notFound();
  const canDelete = s.role !== "guardian" && s.writable.includes(m.classId);
  return (
    <div className={a.viewer}>
      {m.kind === "photo" && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/media/${m.id}`} alt={m.caption ?? "앨범 사진"} />
      )}
      {m.kind === "video" && <video src={`/api/media/${m.id}`} controls playsInline preload="metadata" controlsList="nodownload" />}
      {m.kind === "youtube" && (
        <div className={a.yt}>
          <iframe src={`https://www.youtube-nocookie.com/embed/${m.key}`} title="유튜브 영상" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
        </div>
      )}
      {m.caption && <p style={{ fontSize: 16, margin: 0 }}>{m.caption}</p>}
      <p className={a.muted}>{v.classes.find((c) => c.id === m.classId)?.name} · {longDate(m.createdAt)}</p>
      {canDelete && (
        <form action={deleteMediaAction}>
          <input type="hidden" name="id" value={m.id} />
          <button className={a.btn} style={{ background: "var(--danger)" }}>앨범에서 지우기</button>
        </form>
      )}
    </div>
  );
}

export default function AlbumItemPage({ params }: PageProps<"/album/[id]">) {
  return (
    <>
      <TopBar title="앨범" back="/album" />
      <div className={a.page}>
        <Suspense fallback={<div style={{ minHeight: 300 }} />}>
          <Body params={params} />
        </Suspense>
      </div>
    </>
  );
}
