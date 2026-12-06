import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { MemoryPhotoStore } from "@/engine";
import * as o from "../orgs";
import { canSeeAvatar, makeAvatar, setProfilePhoto } from "../avatar";
import { addUser, makeDb } from "./testdb";

describe("프로필 사진", () => {
  it("정사각 400px JPEG로 만들고 위치정보(EXIF)를 지운다", async () => {
    const withExif = await sharp({ create: { width: 900, height: 600, channels: 3, background: "#20a9ab" } })
      .jpeg()
      .withExif({ IFD0: { Copyright: "secret-gps-test" } })
      .toBuffer();
    expect((await sharp(withExif).metadata()).exif).toBeTruthy();
    const out = await makeAvatar(new Uint8Array(withExif));
    const m = await sharp(out).metadata();
    expect([m.width, m.height, m.format]).toEqual([400, 400, "jpeg"]);
    expect(m.exif).toBeUndefined();
    await expect(makeAvatar(new TextEncoder().encode("not an image"))).rejects.toThrow(o.RuleError);
  });
  it("같은 기관 사람만 볼 수 있다", async () => {
    const db = await makeDb();
    for (const u of ["op", "owner", "teacher", "stranger"]) await addUser(db, u, u === "op");
    const org = await o.applyOrg(db, "owner", "가짜어린이집", "daycare");
    await o.decideOrg(db, "op", org, true);
    await o.redeemInvite(db, "teacher", await o.createInvite(db, "owner", org, "teacher"), "박선생");
    const store = new MemoryPhotoStore();
    await setProfilePhoto(db, store, "teacher", new Uint8Array(await sharp({ create: { width: 50, height: 50, channels: 3, background: "#fff" } }).png().toBuffer()));
    expect(store.files.size).toBe(1);
    expect(await canSeeAvatar(db, "teacher", { userId: "owner", orgId: org })).toBe(true);
    const other = await o.applyOrg(db, "stranger", "다른기관", "school");
    expect(await canSeeAvatar(db, "teacher", { userId: "stranger", orgId: other })).toBe(false);
    expect(await canSeeAvatar(db, "teacher", null, "nope")).toBe(false);
  });
});
