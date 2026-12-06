import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db";
import { hasLocation, readBoxes, stripMoov } from "@/lib/mp4meta";
import * as o from "../orgs";
import { finishVideoUpload, GB, grantMedia, grantsOverview, quotaOf, startVideoUpload, type MediaScope, type VideoStorage } from "../media";
import { addUser, makeDb } from "./testdb";

/** 가짜 MP4: ftyp + moov(trak + udta(©xyz 위치)) + mdat */
function box(type: string, ...kids: Uint8Array[]) {
  const len = 8 + kids.reduce((n, k) => n + k.length, 0);
  const b = new Uint8Array(len);
  new DataView(b.buffer).setUint32(0, len);
  b.set([...type].map((c) => c.charCodeAt(0) & 0xff), 4);
  let o = 8;
  for (const k of kids) {
    b.set(k, o);
    o += k.length;
  }
  return b;
}
const raw = (s: string) => Uint8Array.from([...s].map((c) => c.charCodeAt(0) & 0xff));
function fakeMp4(withLoc = true) {
  const udta = box("udta", box("©xyz", raw("+36.3504+127.3845/")));
  const moov = box("moov", box("mvhd", raw("x".repeat(20))), box("trak", box("tkhd", raw("y".repeat(20)))), ...(withLoc ? [udta] : []));
  const parts = [box("ftyp", raw("isom0000")), moov, box("mdat", raw("z".repeat(200)))];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

describe("동영상 위치정보", () => {
  it("udta·meta를 같은 크기의 free로 바꿔 위치정보를 지운다", () => {
    const f = fakeMp4();
    const top = readBoxes(f);
    expect(top.map((b) => b.type)).toEqual(["ftyp", "moov", "mdat"]);
    const moov = f.slice(top[1].start, top[1].start + top[1].size);
    expect(hasLocation(moov)).toBe(true);
    expect(stripMoov(moov)).toBe(1);
    expect(hasLocation(moov)).toBe(false);
    expect(moov.length).toBe(top[1].size);
  });
});

let db: Db, org: number, org2: number, org3: number, cls: number, teacher: MediaScope, files: Map<string, Uint8Array>, store: VideoStorage;

beforeEach(async () => {
  db = await makeDb();
  for (const u of ["op", "owner", "t"]) await addUser(db, u, u === "op");
  org = await o.applyOrg(db, "owner", "가짜어린이집", "daycare");
  org2 = await o.applyOrg(db, "owner", "가짜유치원", "kindergarten");
  org3 = await o.applyOrg(db, "owner", "가짜학교", "school");
  for (const x of [org, org2, org3]) await o.decideOrg(db, "op", x, true);
  cls = await o.createClass(db, "owner", org, "햇살반");
  await o.addChild(db, "owner", org, cls, "가짜아이1", "어머님", true);
  await o.addChild(db, "owner", org, cls, "가짜아이2", "어머님", false);
  teacher = { orgId: org, userId: "t", role: "teacher", writable: [cls], classes: [cls] };
  files = new Map();
  store = {
    presignPut: async (k) => `https://r2.test/${k}`,
    presignGet: async (k) => `https://r2.test/${k}`,
    size: async (k) => files.get(k)?.length ?? null,
    read: async (k, a, b) => files.get(k)!.slice(a, b),
    remove: async (k) => void files.delete(k),
  };
});

describe("동영상 저장소 지급·용량", () => {
  it("최대 2곳, 총 10GB 안에서만 지급한다", async () => {
    await grantMedia(db, "op", org, 6);
    await expect(grantMedia(db, "op", org2, 5)).rejects.toThrow("4.0GB 남았어요");
    await grantMedia(db, "op", org2, 4);
    await expect(grantMedia(db, "op", org3, 0.1)).rejects.toThrow("최대 2곳");
    await expect(grantMedia(db, "owner", org3, 1)).rejects.toThrow("운영자만");
    expect((await grantsOverview(db)).granted).toBe(10 * GB);
  });
  it("선생님만, 동의한 아이만, 남은 용량 안에서 올리고, 위치정보가 남은 영상은 거절한다", async () => {
    const v = { classId: cls, bytes: 0, seconds: 60, contentType: "video/mp4", kids: ["가짜아이1"] };
    await expect(startVideoUpload(db, store, teacher, { ...v, bytes: 1000 })).rejects.toThrow("지급되지 않았어요");
    await grantMedia(db, "op", org, 1);
    await expect(startVideoUpload(db, store, { ...teacher, role: "admin" }, { ...v, bytes: 1000 })).rejects.toThrow("선생님만");
    await expect(startVideoUpload(db, store, teacher, { ...v, bytes: 1000, kids: ["가짜아이2"] })).rejects.toThrow("동의하지 않은");
    await expect(startVideoUpload(db, store, teacher, { ...v, bytes: 1000, seconds: 200 })).rejects.toThrow("3분");

    const bad = fakeMp4(true);
    const r1 = await startVideoUpload(db, store, teacher, { ...v, bytes: bad.length });
    files.set(r1.url.replace("https://r2.test/", ""), bad);
    await expect(finishVideoUpload(db, store, teacher, r1.id)).rejects.toThrow("위치 정보");
    expect((await quotaOf(db, org))!.used).toBe(0); // 돌려받음

    const good = fakeMp4(false);
    const r2 = await startVideoUpload(db, store, teacher, { ...v, bytes: good.length + 50 });
    files.set(r2.url.replace("https://r2.test/", ""), good);
    await finishVideoUpload(db, store, teacher, r2.id);
    const q = (await quotaOf(db, org))!;
    expect(q.used).toBe(good.length); // 실제 크기로 맞춤
    expect(q.left).toBe(GB - good.length);
    await grantMedia(db, "op", org, 0.0000001); // 약 107바이트만 지급
    await expect(startVideoUpload(db, store, teacher, { ...v, bytes: 200 })).rejects.toThrow("남은 용량");
  });
});

describe("아이가 나오지 않은 사진", () => {
  it("'아이 없음'만 고르면 통과, 이름과 섞으면 막는다", async () => {
    const { checkKids, NO_KIDS } = await import("../media");
    const db2 = await makeDb();
    for (const u of ["op", "owner"]) await addUser(db2, u, u === "op");
    const org = await o.applyOrg(db2, "owner", "가짜어린이집", "daycare");
    await o.decideOrg(db2, "op", org, true);
    const c = await o.createClass(db2, "owner", org, "햇살반");
    expect(await checkKids(db2, c, [NO_KIDS])).toEqual([]);
    await expect(checkKids(db2, c, [NO_KIDS, "가짜아이"])).rejects.toThrow("함께 고를 수 없어요");
    await expect(checkKids(db2, c, [])).rejects.toThrow("골라 주세요");
  });
});
