/**
 * 실제 발송(최고관리자 본인 확인 코드 전용). 알림장 발송에는 쓰지 않는다.
 * 이메일: Resend(RESEND_API_KEY, RESEND_FROM) / 문자: 솔라피(SOLAPI_API_KEY, SOLAPI_API_SECRET, SOLAPI_SENDER)
 */
import { createHmac, randomBytes } from "node:crypto";
import type { Mail } from "./templates";

export const emailReady = () => !!process.env.RESEND_API_KEY;
export const smsReady = () => !!(process.env.SOLAPI_API_KEY && process.env.SOLAPI_API_SECRET && process.env.SOLAPI_SENDER);

export async function sendEmail(to: string, mail: Mail) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.RESEND_FROM || "다정한 알림장 <onboarding@resend.dev>", to: [to], subject: mail.subject, html: mail.html, text: mail.text }),
  });
  if (!r.ok) throw new Error(`email ${r.status}: ${(await r.text()).slice(0, 200)}`);
}

export async function sendSms(to: string, text: string) {
  const key = process.env.SOLAPI_API_KEY!;
  const date = new Date().toISOString();
  const salt = randomBytes(16).toString("hex");
  const signature = createHmac("sha256", process.env.SOLAPI_API_SECRET!).update(date + salt).digest("hex");
  const r = await fetch("https://api.solapi.com/messages/v4/send", {
    method: "POST",
    headers: {
      Authorization: `HMAC-SHA256 apiKey=${key}, date=${date}, salt=${salt}, signature=${signature}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ message: { to: to.replace(/\D/g, ""), from: process.env.SOLAPI_SENDER!.replace(/\D/g, ""), text } }),
  });
  if (!r.ok) throw new Error(`sms ${r.status}: ${(await r.text()).slice(0, 200)}`);
}
