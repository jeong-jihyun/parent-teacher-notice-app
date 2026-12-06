import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import * as t from "@/db/schema";
import { Suspense } from "react";
import { ComposeForm } from "@/features/ComposeForm";
import { sanitizeNoticeHtml, youtubeForEditor } from "@/lib/rich-text";
import { photoUrl } from "@/lib/views";
import { requireViewer, repoFor } from "@/server/viewer";
import { noticeFiles } from "@/server/notice-files";
import { TopBar } from "@/ui";
import s from "../../../screens.module.css";

async function Edit({ params }: { params: PageProps<"/notices/[id]/edit">["params"] }) {
  const id = Number((await params).id);
  const v = await requireViewer();
  const repo = repoFor(v);
  const n = Number.isInteger(id) ? await repo.noticeById(id) : null;
  if (!n || !v.classes.some((c) => c.id === n.classId)) notFound();
  if (!v.writable.includes(n.classId)) return <p className={s.pad}>이 알림장은 담당 선생님이나 관리자만 고칠 수 있어요.</p>;
  const cls = v.classes.find((c) => c.id === n.classId)!;
  const [{ pub }] = await v.db.select({ pub: t.notices.isPublic }).from(t.notices).where(eq(t.notices.id, n.id));
  const kids = (await repo.activeGuardians(n.classId)).map((g) => ({ child: g.child, photoOk: g.photoOk })).sort((a, b) => a.child.localeCompare(b.child, "ko"));
  // 저장된 본문 → 에디터용(본문 사진은 화면 주소를 붙여 보여 주고, 저장할 때 다시 열쇠로 바꾼다)
  const html = n.bodyHtml
    ? youtubeForEditor(sanitizeNoticeHtml(n.bodyHtml)).replace(/<img[^>]*data-photo-key="([^"]+)"[^>]*>/g, (_m, k: string) => `<img data-photo="k:${k}" src="${photoUrl(k)}">`)
    : n.body.split("\n").map((l) => `<p>${l.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</p>`).join("");
  return (
    <div className={`${s.pad} ${s.wrap}`}>
      <ComposeForm
        className={cls.name}
        classId={cls.id}
        kind={n.kind}
        kids={kids}
        edit={{ noticeId: n.id, title: n.title, html, items: n.items, important: n.important, isPublic: pub, photos: n.photos.map((p) => ({ key: p.key, url: photoUrl(p.key) })), files: (await noticeFiles(v.db, n.id)).map((f) => ({ key: f.key, name: f.name, size: f.size })) }}
      />
    </div>
  );
}

export default function EditNoticePage({ params }: PageProps<"/notices/[id]/edit">) {
  return (
    <>
      <TopBar title="알림장 고치기" back="/notices" />
      <Suspense>
        <Edit params={params} />
      </Suspense>
    </>
  );
}
