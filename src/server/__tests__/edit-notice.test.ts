import { beforeEach, describe, expect, it } from "vitest";
import sharp from "sharp";
import { deleteNotice, editNotice, MemoryPhotoStore, NoticeError, openByToken, publish } from "@/engine";
import type { Db } from "@/db";
import * as o from "../orgs";
import { DrizzleRepo } from "../drizzle-repo";
import { addUser, makeDb } from "./testdb";

const jpeg = async () => new Uint8Array(await sharp({ create: { width: 40, height: 30, channels: 3, background: "#20a9ab" } }).jpeg().toBuffer());
let db: Db, repo: DrizzleRepo, store: MemoryPhotoStore, noticeId: number, firstKey: string;

beforeEach(async () => {
  db = await makeDb();
  for (const u of ["op", "owner"]) await addUser(db, u, u === "op");
  const org = await o.applyOrg(db, "owner", "가짜어린이집", "daycare");
  await o.decideOrg(db, "op", org, true);
  const cls = await o.createClass(db, "owner", org, "햇살반");
  await o.addChild(db, "owner", org, cls, "가짜아이1", "어머님", true);
  await o.addChild(db, "owner", org, cls, "가짜아이2", "아버님", false);
  repo = new DrizzleRepo(db, org, "owner");
  store = new MemoryPhotoStore();
  const r = await publish(repo, store, { className: "햇살반", title: "처음 제목", body: "처음", bodyHtml: '<p>처음</p><img data-photo="0" />', photos: [{ name: "a.jpg", data: await jpeg() }], kidsInPhotos: ["가짜아이1"] });
  noticeId = r.noticeId;
  firstKey = r.photos[0].key;
});

describe("알림장 수정·삭제", () => {
  it("글을 고치고 사진을 바꾸면 읽음 기록은 남고, 뺀 사진은 저장소에서도 지운다", async () => {
    const [d] = await repo.deliveriesForNotice(noticeId);
    await openByToken(repo, d.token);
    const r = await editNotice(repo, store, {
      noticeId, title: "고친 제목", body: "고침", bodyHtml: '<p>고침</p><img data-photo="0" /><img data-photo-key="남의열쇠.jpg" />', keepPhotoKeys: [],
      photos: [{ name: "b.jpg", data: await jpeg() }], kidsInPhotos: ["가짜아이1"], now: new Date("2026-12-06T10:00:00Z"),
    });
    const n = (await repo.noticeById(noticeId))!;
    expect(n.title).toBe("고친 제목");
    expect(n.updated).toBe("2026-12-06T10:00:00.000Z");
    expect(n.photos.map((p) => p.key)).toEqual([r.added[0].key]);
    expect(n.bodyHtml).toBe(`<p>고침</p><img data-photo-key="${r.added[0].key}" /><img  />`); // 다른 알림장 사진 열쇠는 못 끼워 넣음
    expect(store.files.has(firstKey)).toBe(false);
    expect((await repo.deliveriesForNotice(noticeId)).filter((x) => x.readAt)).toHaveLength(1);
  });
  it("새 사진에 동의 없는 아이가 있으면 아무것도 바뀌지 않는다", async () => {
    await expect(
      editNotice(repo, store, { noticeId, title: "x", body: "x", keepPhotoKeys: [firstKey], photos: [{ name: "c.jpg", data: await jpeg() }], kidsInPhotos: ["가짜아이2"] }),
    ).rejects.toThrow(NoticeError);
    const n = (await repo.noticeById(noticeId))!;
    expect(n.title).toBe("처음 제목");
    expect(store.files.size).toBe(1);
  });
  it("지우면 전달 기록과 사진도 함께 사라진다", async () => {
    await deleteNotice(repo, store, noticeId);
    expect(await repo.noticeById(noticeId)).toBeNull();
    expect(await repo.deliveriesForNotice(noticeId)).toHaveLength(0);
    expect(store.files.size).toBe(0);
  });
});
