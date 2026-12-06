import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db";
import { emailCodeMail } from "../send/templates";
import { loginWithPassword, requestEmailCode, resetPasswordWithCode, signUpWithCode } from "../password";
import { addUser, makeDb } from "./testdb";

let db: Db;
let sent: string[];
const send = async (_to: string, m: { text: string }) => void sent.push(m.text);
const lastCode = () => sent.at(-1)!.match(/\d{6}/)![0];
const T0 = Date.parse("2026-12-06T00:00:00Z");

beforeEach(async () => {
  db = await makeDb();
  sent = [];
});

describe("메일+비밀번호", () => {
  it("메일 코드로 가입하고 비밀번호로 로그인한다", async () => {
    await requestEmailCode(db, "New@Example.test", "signup", send, (c) => emailCodeMail("signup", c), T0);
    await expect(signUpWithCode(db, "new@example.test", "새선생", "short1", lastCode(), T0 + 1000)).rejects.toThrow("8~72자");
    await signUpWithCode(db, "new@example.test", "새선생", "goodpass1", lastCode(), T0 + 1000);
    expect(await loginWithPassword(db, "NEW@example.test", "goodpass1")).toMatchObject({ email: "new@example.test" });
    expect(await loginWithPassword(db, "new@example.test", "wrongpass1")).toBeNull();
  });
  it("틀린 코드로는 가입할 수 없고, 다섯 번 틀리면 잠긴다", async () => {
    await requestEmailCode(db, "a@example.test", "signup", send, (c) => emailCodeMail("signup", c), T0);
    const wrong = lastCode() === "000000" ? "111111" : "000000";
    await expect(signUpWithCode(db, "a@example.test", "가", "goodpass1", wrong, T0 + 1000)).rejects.toThrow("맞지 않아요");
    await signUpWithCode(db, "a@example.test", "가", "goodpass1", lastCode(), T0 + 2000);
    for (let i = 0; i < 5; i++) expect(await loginWithPassword(db, "a@example.test", "bad", T0 + 3000)).toBeNull();
    expect(await loginWithPassword(db, "a@example.test", "goodpass1", T0 + 4000)).toBeNull(); // 잠김
    expect(await loginWithPassword(db, "a@example.test", "goodpass1", T0 + 11 * 60_000)).not.toBeNull(); // 10분 뒤 풀림
  });
  it("같은 메일로 SNS 가입한 계정에는 비밀번호만 붙고, 재설정도 된다", async () => {
    await addUser(db, "sns-user"); // email: sns-user@example.test
    await requestEmailCode(db, "sns-user@example.test", "signup", send, (c) => emailCodeMail("signup", c), T0);
    expect(await signUpWithCode(db, "sns-user@example.test", "이름", "goodpass1", lastCode(), T0 + 1000)).toBe("sns-user");
    await requestEmailCode(db, "sns-user@example.test", "reset", send, (c) => emailCodeMail("reset", c), T0 + 120_000);
    await resetPasswordWithCode(db, "sns-user@example.test", "newpass22", lastCode(), T0 + 121_000);
    expect(await loginWithPassword(db, "sns-user@example.test", "newpass22", T0 + 122_000)).not.toBeNull();
  });
  it("가입하지 않은 메일로 재설정을 요청하면 메일을 보내지 않는다", async () => {
    await requestEmailCode(db, "nobody@example.test", "reset", send, (c) => emailCodeMail("reset", c), T0);
    expect(sent).toHaveLength(0);
  });
});
