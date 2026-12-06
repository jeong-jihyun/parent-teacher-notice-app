/** 화면용 데이터 묶음 */
import { deliveryList, type NoticeRow } from "@/engine";
import { demo, me } from "./demo";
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
};

export async function listNotices(role: Role, kind?: NoticeRow["kind"]): Promise<ListItem[]> {
  const { repo, cls } = await demo();
  const mine = role === "parent" ? await me() : null;
  const out: ListItem[] = [];
  for (const n of await repo.listNotices(cls.id)) {
    if (kind && n.kind !== kind) continue;
    const ds = await repo.deliveriesForNotice(n.id);
    const myD = mine ? ds.find((d) => d.guardianId === mine.id) : null;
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
    });
  }
  return out;
}

export async function noticeDetail(id: number, role: Role) {
  const { repo } = await demo();
  const n = await repo.noticeById(id);
  if (!n) return null;
  const list = await deliveryList(repo, id);
  const mine = role === "parent" ? await me() : null;
  const myD = mine ? list.find((d) => d.guardianId === mine.id) : null;
  return {
    notice: n,
    photos: n.photos.map((p) => ({ ...p, url: photoUrl(p.key) })),
    read: list.filter((d) => d.readAt).length,
    total: list.length,
    myReadAt: myD?.readAt ?? null,
  };
}
