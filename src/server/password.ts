/**
 * 메일+비밀번호 로그인: 비밀번호는 scrypt 해시만 저장. 5번 틀리면 10분 잠금.
 * 가입·재설정은 메일로 받은 6자리 코드로 메일 주인임을 먼저 확인한다(남의 메일로 가입해 초대 자리를 가로채지 못하게).
 */
import { createHash, randomBytes, randomInt, scrypt as _scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import type { Db } from "@/db";
import * as t from "@/db/schema";
import { RuleError } from "./orgs";
import type { Mail } from "./send/templates";

const scrypt = promisify(_scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LOCK_AFTER = 5;
const LOCK_MS = 10 * 60_000;
const CODE_TTL = 10 * 60_000;

export const normEmail = (e: string) => e.trim().toLowerCase();

export function checkPasswordRule(pw: string) {
  if (pw.length < 8 || pw.length > 72) throw new RuleError("비밀번호는 8~72자로 정해 주세요");
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) throw new RuleError("비밀번호에 영문과 숫자를 함께 넣어 주세요");
}

export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  const key = await scrypt(pw, salt, 64);
  return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function verifyPassword(pw: string, stored: string) {
  const [alg, s, k] = stored.split("$");
  if (alg !== "scrypt" || !s || !k) return false;
  const want = Buffer.from(k, "base64");
  const got = await scrypt(pw, Buffer.from(s, "base64"), want.length);
  return timingSafeEqual(want, got);
}

/** 로그인 확인. 성공하면 사용자, 아니면 null(이유는 밝히지 않는다) */
export async function loginWithPassword(db: Db, emailIn: string, pw: string, now = Date.now()) {
  const email = normEmail(emailIn);
  if (!EMAIL_RE.test(email) || !pw) return null;
  const [u] = await db.select().from(t.users).where(eq(t.users.email, email));
  if (!u?.passwordHash) {
    await hashPassword(pw); // 계정 유무를 시간으로 알 수 없게
    return null;
  }
  if (u.lockedUntil && new Date(u.lockedUntil).getTime() > now) return null;
  if (!(await verifyPassword(pw, u.passwordHash))) {
    const fails = u.failedLogins + 1;
    await db
      .update(t.users)
      .set(fails >= LOCK_AFTER ? { failedLogins: 0, lockedUntil: new Date(now + LOCK_MS).toISOString() } : { failedLogins: fails })
      .where(eq(t.users.id, u.id));
    return null;
  }
  if (u.failedLogins || u.lockedUntil) await db.update(t.users).set({ failedLogins: 0, lockedUntil: null }).where(eq(t.users.id, u.id));
  return { id: u.id, name: u.name, email: u.email, image: u.image };
}

// ===== 메일 확인 코드 =====
const codeHash = (email: string, purpose: string, code: string) => createHash("sha256").update(`${process.env.AUTH_SECRET ?? ""}:${purpose}:${email}:${code}`).digest("hex");

export async function requestEmailCode(db: Db, emailIn: string, purpose: "signup" | "reset", send: (to: string, mail: Mail) => Promise<void>, mail: (code: string) => Mail, now = Date.now()) {
  const email = normEmail(emailIn);
  if (!EMAIL_RE.test(email)) throw new RuleError("메일 주소 형식이 맞지 않아요");
  const recent = await db
    .select()
    .from(t.emailCodes)
    .where(and(eq(t.emailCodes.email, email), gt(t.emailCodes.createdAt, new Date(now - 3_600_000).toISOString())))
    .orderBy(desc(t.emailCodes.createdAt));
  if (recent.length >= 5) throw new RuleError("요청이 너무 많아요. 1시간 뒤 다시 시도해 주세요");
  if (recent[0] && now - new Date(recent[0].createdAt).getTime() < 60_000) throw new RuleError("1분 뒤에 다시 받을 수 있어요");
  const [u] = await db.select({ id: t.users.id, pw: t.users.passwordHash }).from(t.users).where(eq(t.users.email, email));
  if (purpose === "signup" && u?.pw) throw new RuleError("이미 가입한 메일이에요. 로그인하거나 비밀번호를 다시 정해 주세요");
  // 재설정: 가입하지 않은 메일이어도 같은 안내를 보여 준다(가입 여부 노출 방지) — 메일은 보내지 않음
  if (purpose === "reset" && !u?.pw) return;
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  try {
    await send(email, mail(code));
  } catch (e) {
    console.error("[email-code] send failed", e);
    throw new RuleError("메일을 보내지 못했어요. 잠시 뒤 다시 시도해 주세요");
  }
  await db.insert(t.emailCodes).values({ email, purpose, codeHash: codeHash(email, purpose, code), expiresAt: new Date(now + CODE_TTL).toISOString(), createdAt: new Date(now).toISOString() });
}

async function consumeEmailCode(db: Db, email: string, purpose: "signup" | "reset", input: string, now: number) {
  const [row] = await db
    .select()
    .from(t.emailCodes)
    .where(and(eq(t.emailCodes.email, email), eq(t.emailCodes.purpose, purpose), isNull(t.emailCodes.usedAt), gt(t.emailCodes.expiresAt, new Date(now).toISOString())))
    .orderBy(desc(t.emailCodes.createdAt))
    .limit(1);
  if (!row) throw new RuleError("유효한 인증번호가 없어요. 다시 받아 주세요");
  if (row.attempts >= 5) throw new RuleError("입력 횟수를 넘었어요. 인증번호를 다시 받아 주세요");
  if (row.codeHash !== codeHash(email, purpose, input.replace(/\D/g, ""))) {
    await db.update(t.emailCodes).set({ attempts: row.attempts + 1 }).where(eq(t.emailCodes.id, row.id));
    throw new RuleError(`인증번호가 맞지 않아요 (${row.attempts + 1}/5)`);
  }
  await db.update(t.emailCodes).set({ usedAt: new Date(now).toISOString() }).where(eq(t.emailCodes.id, row.id));
}

/** 가입: 코드 확인 → 계정 만들기(같은 메일로 SNS 가입한 계정이 있으면 그 계정에 비밀번호를 붙인다) */
export async function signUpWithCode(db: Db, emailIn: string, name: string, pw: string, code: string, now = Date.now()) {
  const email = normEmail(emailIn);
  const nm = name.trim();
  if (!nm || nm.length > 20) throw new RuleError("이름을 1~20자로 적어 주세요");
  checkPasswordRule(pw);
  await consumeEmailCode(db, email, "signup", code, now);
  const hash = await hashPassword(pw);
  const [u] = await db.select().from(t.users).where(eq(t.users.email, email));
  if (u) {
    if (u.passwordHash) throw new RuleError("이미 가입한 메일이에요");
    await db.update(t.users).set({ passwordHash: hash, emailVerified: new Date(now) }).where(eq(t.users.id, u.id));
    return u.id;
  }
  const [created] = await db.insert(t.users).values({ name: nm, email, passwordHash: hash, emailVerified: new Date(now) }).returning({ id: t.users.id });
  return created.id;
}

/** 비밀번호 다시 정하기 */
export async function resetPasswordWithCode(db: Db, emailIn: string, pw: string, code: string, now = Date.now()) {
  const email = normEmail(emailIn);
  checkPasswordRule(pw);
  await consumeEmailCode(db, email, "reset", code, now);
  const hash = await hashPassword(pw);
  await db.update(t.users).set({ passwordHash: hash, failedLogins: 0, lockedUntil: null }).where(eq(t.users.email, email));
}
