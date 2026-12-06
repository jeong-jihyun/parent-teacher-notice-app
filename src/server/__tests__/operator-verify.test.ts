import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db";
import { getMembership, RuleError } from "../orgs";
import { requestCode, verifyCode } from "../operator-verify";
import { addUser, makeDb } from "./testdb";

let db: Db;
let sent: string[];
const deps = { email: async (_to: string, _s: string, text: string) => void sent.push(text), sms: async (_to: string, text: string) => void sent.push(text) };
const codeOf = () => sent.at(-1)!.match(/\d{6}/)![0];

beforeEach(async () => {
  db = await makeDb();
  await addUser(db, "kakao-user");
  sent = [];
  vi.stubEnv("OPERATOR_EMAILS", "boss@example.test");
  vi.stubEnv("OPERATOR_PHONES", "010-0000-0000");
  vi.stubEnv("RESEND_API_KEY", "test");
  vi.stubEnv("SOLAPI_API_KEY", "k");
  vi.stubEnv("SOLAPI_API_SECRET", "s");
  vi.stubEnv("SOLAPI_SENDER", "0200000000");
});
afterEach(() => vi.unstubAllEnvs());

describe("최고관리자 본인 확인(문자·이메일)", () => {
  it("맞는 인증번호를 넣으면 이메일 없는 계정도 최고관리자가 된다", async () => {
    expect(await requestCode(db, "kakao-user", "sms", deps)).toBe("010-****-0000");
    await verifyCode(db, "kakao-user", codeOf());
    expect((await getMembership(db, "kakao-user")).isOperator).toBe(true);
  });
  it("틀린 번호 5번이면 막히고, 1분 안에 다시 받을 수 없다", async () => {
    await requestCode(db, "kakao-user", "email", deps, 1_000_000);
    await expect(requestCode(db, "kakao-user", "email", deps, 1_000_000 + 30_000)).rejects.toThrow("1분 뒤");
    const wrong = codeOf() === "000000" ? "111111" : "000000";
    for (let i = 0; i < 5; i++) await expect(verifyCode(db, "kakao-user", wrong, 1_000_000 + 1000)).rejects.toThrow(RuleError);
    await expect(verifyCode(db, "kakao-user", codeOf(), 1_000_000 + 2000)).rejects.toThrow("횟수");
    expect((await getMembership(db, "kakao-user")).isOperator).toBe(false);
  });
  it("10분이 지나면 쓸 수 없다", async () => {
    await requestCode(db, "kakao-user", "email", deps, 1_000_000);
    await expect(verifyCode(db, "kakao-user", codeOf(), 1_000_000 + 11 * 60_000)).rejects.toThrow("유효한 인증번호가 없어요");
  });
});
