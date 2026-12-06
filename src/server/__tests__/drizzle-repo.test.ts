import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { MemoryPhotoStore, NoticeError, openByToken, publish, deliveryList } from "@/engine";
import * as o from "../orgs";
import { DrizzleRepo, orgIdForToken } from "../drizzle-repo";
import { addUser, makeDb } from "./testdb";

async function jpeg() {
  return new Uint8Array(await sharp({ create: { width: 40, height: 30, channels: 3, background: "#20a9ab" } }).jpeg().toBuffer());
}

describe("DrizzleRepo + 엔진(Postgres)", () => {
  it("알림장 게시 → 아이마다 전달 기록 → 토큰으로 열면 첫 확인 시각만 남는다", async () => {
    const db = await makeDb();
    await addUser(db, "op", true);
    await addUser(db, "owner");
    const org = await o.applyOrg(db, "owner", "가짜어린이집", "daycare");
    await o.decideOrg(db, "op", org, true);
    const cls = await o.createClass(db, "owner", org, "햇살반");
    await o.addChild(db, "owner", org, cls, "가짜아이1", "어머님", true);
    await o.addChild(db, "owner", org, cls, "가짜아이2", "아버님", false);

    const repo = new DrizzleRepo(db, org, "owner");
    const store = new MemoryPhotoStore();
    const r = await publish(repo, store, { className: "햇살반", title: "숲 체험", body: "즐거웠어요", bodyHtml: '<p>즐거웠어요</p><img data-photo="0" /><img data-photo="5" />', photos: [{ name: "a.jpg", data: await jpeg() }], kidsInPhotos: ["가짜아이1"] });
    const saved = await repo.noticeById(r.noticeId);
    expect(saved?.bodyHtml).toBe(`<p>즐거웠어요</p><img data-photo-key="${r.photos[0].key}" /><img  />`);
    expect(r.guardians).toBe(2);
    expect(r.photos).toHaveLength(1);

    const ds = await repo.deliveriesForNotice(r.noticeId);
    expect(await orgIdForToken(db, ds[0].token)).toBe(org);
    const first = await openByToken(repo, ds[0].token, new Date("2026-12-06T01:00:00Z"));
    const again = await openByToken(repo, ds[0].token, new Date("2026-12-06T05:00:00Z"));
    expect(again.readAt).toBe(first.readAt);
    const list = await deliveryList(repo, r.noticeId);
    expect(list.filter((d) => d.readAt)).toHaveLength(1);

    // 다른 기관 범위의 저장소로는 보이지 않는다
    const otherOrg = await o.applyOrg(db, "owner", "다른기관", "school");
    expect(await new DrizzleRepo(db, otherOrg).noticeById(r.noticeId)).toBeNull();
  });

  it("동의 없는 아이가 사진에 있으면 DB에도 사진 저장소에도 아무것도 남지 않는다", async () => {
    const db = await makeDb();
    await addUser(db, "op", true);
    await addUser(db, "owner");
    const org = await o.applyOrg(db, "owner", "가짜어린이집", "daycare");
    await o.decideOrg(db, "op", org, true);
    const cls = await o.createClass(db, "owner", org, "햇살반");
    await o.addChild(db, "owner", org, cls, "가짜아이2", "아버님", false);
    const repo = new DrizzleRepo(db, org);
    const store = new MemoryPhotoStore();
    await expect(
      publish(repo, store, { className: "햇살반", title: "t", body: "b", photos: [{ name: "a.jpg", data: await jpeg() }], kidsInPhotos: ["가짜아이2"] }),
    ).rejects.toThrow(NoticeError);
    expect(await repo.countNotices()).toBe(0);
    expect(store.files.size).toBe(0);
  });
});
