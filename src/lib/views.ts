/** 화면용 데이터 묶음(로그인한 사용자 범위로만 읽는다) */
import { deliveryList, type NoticeRow } from "@/engine";
import { requireViewer, repoFor } from "@/server/viewer";
import { noticeAuthor } from "@/server/avatar";
import { noticeFiles } from "@/server/notice-files";
import type { Role } from "./role";

export const photoUrl = (key: string) => `/api/photos/${encodeURIComponent(key)}`;

export type ListItem = {
  id: number;
  kind: NoticeRow["kind"];
  title: string;
  preview: string;
  important: boolean;
  created: string;
  photo: string | null;
  unread: boolean; // 보호자: 내가 아직 확인 안 함
  read: number;
  total: number;
  className: string;
};

 
export async function listNotices(_role: Role, kind?: NoticeRow["kind"]): Promise<ListItem[]> {
  const v = await requireViewer();
  const repo = repoFor(v);
  const out: ListItem[] = [];
  for (const cls of v.classes) {
    for (const n of await repo.listNotices(cls.id)) {
      if (kind && n.kind !== kind) continue;
      const ds = await repo.deliveriesForNotice(n.id);
      const myD = v.child ? ds.find((d) => d.guardianId === v.child!.id) : null;
      if (v.child && !myD) continue; // 아이가 받은 소식만
      out.push({
        id: n.id,
        kind: n.kind,
        title: n.title,
        preview: n.body.replace(/\s+/g, " ").slice(0, 80),
        important: n.important,
        created: n.created,
        photo: n.photos[0] ? photoUrl(n.photos[0].key) : null,
        unread: !!myD && !myD.readAt,
        read: ds.filter((d) => d.readAt).length,
        total: ds.length,
        className: cls.name,
      });
    }
  }
  return out.sort((a, b) => b.created.localeCompare(a.created) || b.id - a.id);
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function noticeDetail(id: number, _role: Role) {
  const v = await requireViewer();
  const repo = repoFor(v);
  const n = await repo.noticeById(id);
  if (!n || !v.classes.some((c) => c.id === n.classId)) return null;
  const list = await deliveryList(repo, id);
  const myD = v.child ? list.find((d) => d.guardianId === v.child!.id) : null;
  if (v.child && !myD) return null;
  return {
    notice: n,
    photos: n.photos.map((p) => ({ ...p, url: photoUrl(p.key) })),
    read: list.filter((d) => d.readAt).length,
    total: list.length,
    myReadAt: myD?.readAt ?? null,
    canEdit: v.writable.includes(n.classId),
    authorRef: await noticeAuthor(v.db, n.id),
    files: await noticeFiles(v.db, n.id),
  };
}
