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
