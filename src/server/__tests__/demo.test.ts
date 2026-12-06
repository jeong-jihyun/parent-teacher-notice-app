import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import * as t from "@/db/schema";
import { makeDemoAccounts } from "../demo";
import { loginWithPassword } from "../password";
import { addUser, makeDb } from "./testdb";

describe("체험용 계정", () => {
  it("최고관리자만 만들고, 다시 누르면 비밀번호만 새로 바뀐다", async () => {
    const db = await makeDb();
    await addUser(db, "op", true);
    await addUser(db, "x");
    await expect(makeDemoAccounts(db, "x")).rejects.toThrow();
    const a = await makeDemoAccounts(db, "op");
    expect(a.map((r) => r.email)).toEqual(["admin@dajeong.test", "teacher@dajeong.test", "parent@dajeong.test"]);
    const parent = a[2];
    expect((await loginWithPassword(db, parent.email, parent.password))?.email).toBe("parent@dajeong.test");
    const [kid] = await db.select().from(t.children).where(eq(t.children.name, "하늘이"));
    expect(JSON.stringify(kid)).toContain("demo-parent");
    const b = await makeDemoAccounts(db, "op");
    expect(await loginWithPassword(db, parent.email, parent.password)).toBeNull();
    expect((await loginWithPassword(db, parent.email, b[2].password))?.email).toBe("parent@dajeong.test");
    expect((await db.select().from(t.orgs)).length).toBe(1);
  });
});
