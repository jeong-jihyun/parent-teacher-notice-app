import { describe, expect, it } from "vitest";
import * as o from "../orgs";
import { cleanSlug, orgBySlug, pickContext, setOrgSlug } from "../org-slug";
import { addUser, makeDb } from "./testdb";

describe("기관 전용 입구 주소", () => {
  it("규칙: 영어 소문자 3~30자, 앱 주소와 겹치면 안 됨", () => {
    expect(cleanSlug(" Haessal ")).toBe("haessal");
    expect(() => cleanSlug("햇살")).toThrow("영어 소문자");
    expect(() => cleanSlug("ab")).toThrow();
    expect(() => cleanSlug("login")).toThrow("앱이 쓰는 주소");
  });
  it("최고관리자만 정하고, 겹치면 막고, 승인된 기관만 찾는다", async () => {
    const db = await makeDb();
    for (const u of ["op", "owner", "x"]) await addUser(db, u, u === "op");
    const a = await o.applyOrg(db, "owner", "햇살어린이집", "daycare");
    const b = await o.applyOrg(db, "owner", "달빛어린이집", "daycare");
    await expect(setOrgSlug(db, "x", a, "haessal")).rejects.toThrow();
    await setOrgSlug(db, "op", a, "haessal");
    expect(await orgBySlug(db, "haessal")).toBeNull(); // 아직 승인 전
    await o.decideOrg(db, "op", a, true);
    expect((await orgBySlug(db, "HAESSAL"))?.name).toBe("햇살어린이집");
    await expect(setOrgSlug(db, "op", b, "haessal")).rejects.toThrow("다른 기관");
  });
  it("그 기관에서 가진 자리를 고른다", () => {
    const m = { admin: [{ orgId: 2 }], teacher: [{ orgId: 1 }], guardian: [{ orgId: 1, childId: 9 }, { orgId: 3, childId: 7 }] };
    expect(pickContext(m, 2)).toBe("admin:2");
    expect(pickContext(m, 1)).toBe("teacher:1");
    expect(pickContext(m, 3)).toBe("guardian:7");
    expect(pickContext(m, 4)).toBeNull();
  });
});

describe("기관 이름 바꾸기", () => {
  it("관리자·최고관리자만 바꾸고 2~40자", async () => {
    const db = await makeDb();
    for (const u of ["op", "owner", "x"]) await addUser(db, u, u === "op");
    const id = await o.applyOrg(db, "owner", "햇살어린이집", "daycare");
    await o.decideOrg(db, "op", id, true);
    await expect(o.renameOrg(db, "x", id, "다른이름")).rejects.toThrow();
    await expect(o.renameOrg(db, "owner", id, "a")).rejects.toThrow("2~40자");
    expect(await o.renameOrg(db, "owner", id, " 햇살숲어린이집 ")).toBe("햇살숲어린이집");
    expect(await o.renameOrg(db, "op", id, "햇살어린이집")).toBe("햇살어린이집");
  });
});

describe("비회원 공지", () => {
  it("외부 공개로 체크한 공지만 보인다", async () => {
    const { publicNotices, publicNotice } = await import("../org-slug");
    const t = await import("@/db/schema");
    const db = await makeDb();
    for (const u of ["op", "owner"]) await addUser(db, u, u === "op");
    const org = await o.applyOrg(db, "owner", "햇살어린이집", "daycare");
    await o.decideOrg(db, "op", org, true);
    const c = await o.createClass(db, "owner", org, "햇살반");
    const base = { orgId: org, classId: c, body: "본문", createdAt: new Date().toISOString() };
    const [a] = await db.insert(t.notices).values({ ...base, kind: "announcement", title: "공개 공지", isPublic: true }).returning();
    const [b] = await db.insert(t.notices).values({ ...base, kind: "announcement", title: "내부 공지" }).returning();
    await db.insert(t.notices).values({ ...base, kind: "notice", title: "알림장", isPublic: true });
    expect((await publicNotices(db, org)).map((n) => n.title)).toEqual(["공개 공지"]);
    expect(await publicNotice(db, org, b.id)).toBeNull();
    expect((await publicNotice(db, org, a.id))?.title).toBe("공개 공지");
  });
});
