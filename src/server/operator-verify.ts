/** 최고관리자 본인 확인: 등록된 이메일·휴대폰으로 6자리 코드를 보내고, 맞게 넣으면 그 계정을 최고관리자로 지정한다. */
import { createHash, randomInt } from "node:crypto";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import type { Db } from "@/db";
import * as t from "@/db/schema";
import { operatorEmails, RuleError } from "./orgs";
import { emailReady, sendEmail, sendSms, smsReady } from "./send";

const TTL = 10 * 60_000;
const COOLDOWN = 60_000;
const MAX_PER_HOUR = 5;
const MAX_TRIES = 5;

export const operatorPhones = () => (process.env.OPERATOR_PHONES ?? "").split(",").map((p) => p.replace(/\D/g, "")).filter(Boolean);

const hash = (code: string) => createHash("sha256").update(`${process.env.AUTH_SECRET ?? ""}:${code}`).digest("hex");

export function maskEmail(e: string) {
  const [u, d] = e.split("@");
  return `${u.slice(0, 2)}${"*".repeat(Math.max(1, u.length - 2))}@${d}`;
}
export const maskPhone = (p: string) => `${p.slice(0, 3)}-****-${p.slice(-4)}`;

export function channels() {
  const email = operatorEmails()[0];
  const phone = operatorPhones()[0];
  return {
    email: email && emailReady() ? maskEmail(email) : null,
    sms: phone && smsReady() ? maskPhone(phone) : null,
  };
}

type Deps = { email: typeof sendEmail; sms: typeof sendSms };

export async function requestCode(db: Db, userId: string, channel: "email" | "sms", deps: Deps = { email: sendEmail, sms: sendSms }, now = Date.now()) {
  const target = channel === "email" ? operatorEmails()[0] : operatorPhones()[0];
  const ready = channel === "email" ? emailReady() : smsReady();
  if (!target || !ready) throw new RuleError(channel === "email" ? "이메일 발송이 아직 설정되지 않았어요" : "문자 발송이 아직 설정되지 않았어요");
  const recent = await db.select().from(t.operatorCodes).where(and(eq(t.operatorCodes.userId, userId), gt(t.operatorCodes.createdAt, new Date(now - 3_600_000).toISOString()))).orderBy(desc(t.operatorCodes.createdAt));
  if (recent.length >= MAX_PER_HOUR) throw new RuleError("요청이 너무 많아요. 1시간 뒤 다시 시도해 주세요");
  if (recent[0] && now - new Date(recent[0].createdAt).getTime() < COOLDOWN) throw new RuleError("1분 뒤에 다시 받을 수 있어요");
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const msg = `[다정한 알림장] 최고관리자 인증번호 ${code} (10분 안에 입력)`;
  try {
    if (channel === "email") await deps.email(target, "다정한 알림장 최고관리자 인증번호", `${msg}\n\n본인이 요청하지 않았다면 이 메일을 무시해 주세요.`);
    else await deps.sms(target, msg);
  } catch (e) {
    console.error("[operator-verify] send failed", e);
    const auth = /\b(401|403)\b/.test(String(e));
    throw new RuleError(auth ? `${channel === "email" ? "이메일" : "문자"} 발송 키가 맞지 않아 보내지 못했어요. 키를 다시 확인해 주세요` : "인증번호를 보내지 못했어요. 잠시 뒤 다시 시도해 주세요");
  }
  await db.insert(t.operatorCodes).values({ userId, channel, codeHash: hash(code), expiresAt: new Date(now + TTL).toISOString(), createdAt: new Date(now).toISOString() });
  return channel === "email" ? maskEmail(target) : maskPhone(target);
}

export async function verifyCode(db: Db, userId: string, input: string, now = Date.now()) {
  const code = input.replace(/\D/g, "");
  const [row] = await db
    .select()
    .from(t.operatorCodes)
    .where(and(eq(t.operatorCodes.userId, userId), isNull(t.operatorCodes.usedAt), gt(t.operatorCodes.expiresAt, new Date(now).toISOString())))
    .orderBy(desc(t.operatorCodes.createdAt))
    .limit(1);
  if (!row) throw new RuleError("유효한 인증번호가 없어요. 다시 받아 주세요");
  if (row.attempts >= MAX_TRIES) throw new RuleError("입력 횟수를 넘었어요. 인증번호를 다시 받아 주세요");
  if (row.codeHash !== hash(code)) {
    await db.update(t.operatorCodes).set({ attempts: row.attempts + 1 }).where(eq(t.operatorCodes.id, row.id));
    throw new RuleError(`인증번호가 맞지 않아요 (${row.attempts + 1}/${MAX_TRIES})`);
  }
  await db.transaction(async (tx) => {
    await tx.update(t.operatorCodes).set({ usedAt: new Date(now).toISOString() }).where(eq(t.operatorCodes.id, row.id));
    await tx.update(t.users).set({ isOperator: true }).where(eq(t.users.id, userId));
  });
}
