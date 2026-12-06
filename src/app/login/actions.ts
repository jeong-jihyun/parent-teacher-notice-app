"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
import { signIn } from "@/auth";
import { getDb } from "@/db";
import { RuleError } from "@/server/orgs";
import { normEmail, requestEmailCode, resetPasswordWithCode, signUpWithCode } from "@/server/password";
import { sendEmail } from "@/server/send";
import { emailCodeMail } from "@/server/send/templates";

const safeNext = (v: FormDataEntryValue | null) => (typeof v === "string" && v.startsWith("/") && !v.startsWith("//") ? v : "/go");
const fail = (path: string, msg: string): never => redirect(`${path}?err=${encodeURIComponent(msg)}`);
const COOKIE = { path: "/", httpOnly: true, secure: true, sameSite: "lax" as const, maxAge: 15 * 60 };

export async function passwordLogin(formData: FormData) {
  try {
    await signIn("password", { email: String(formData.get("email") ?? ""), password: String(formData.get("password") ?? ""), redirectTo: safeNext(formData.get("next")) });
  } catch (e) {
    if (e instanceof AuthError) {
      // 전용 입구(/haessal/enter)에서 왔으면 그 입구 로그인 화면으로 돌아간다
      const m = safeNext(formData.get("next")).match(/^\/([a-z][a-z0-9-]{2,29})\/enter$/);
      fail(m ? `/${m[1]}/login` : "/login", "메일 주소나 비밀번호가 맞지 않아요. 5번 틀리면 10분 동안 잠겨요.");
    }
    throw e;
  }
}

/** 가입 1단계: 메일로 인증번호 보내기(메일 주소는 주소창이 아니라 잠깐 쓰는 쿠키에 둔다) */
export async function signupSendCode(formData: FormData) {
  const email = normEmail(String(formData.get("email") ?? ""));
  const name = String(formData.get("name") ?? "").trim();
  if (!name) fail("/signup", "이름을 적어 주세요");
  try {
    await requestEmailCode(getDb(), email, "signup", sendEmail, (c) => emailCodeMail("signup", c));
  } catch (e) {
    if (e instanceof RuleError) fail("/signup", e.message);
    throw e;
  }
  const c = await cookies();
  c.set("signup_email", email, COOKIE);
  c.set("signup_name", encodeURIComponent(name.slice(0, 20)), COOKIE);
  redirect("/signup?step=code");
}

export async function signupFinish(formData: FormData) {
  const c = await cookies();
  const email = c.get("signup_email")?.value;
  const name = decodeURIComponent(c.get("signup_name")?.value ?? "");
  if (!email) fail("/signup", "처음부터 다시 해 주세요");
  const pw = String(formData.get("password") ?? "");
  if (pw !== String(formData.get("password2") ?? "")) fail("/signup", "두 비밀번호가 달라요");
  try {
    await signUpWithCode(getDb(), email!, name, pw, String(formData.get("code") ?? ""));
  } catch (e) {
    if (e instanceof RuleError) redirect(`/signup?step=code&err=${encodeURIComponent(e.message)}`);
    throw e;
  }
  c.delete("signup_email");
  c.delete("signup_name");
  await signIn("password", { email, password: pw, redirectTo: "/" });
}

export async function resetSendCode(formData: FormData) {
  const email = normEmail(String(formData.get("email") ?? ""));
  try {
    await requestEmailCode(getDb(), email, "reset", sendEmail, (c) => emailCodeMail("reset", c));
  } catch (e) {
    if (e instanceof RuleError) fail("/reset", e.message);
    throw e;
  }
  (await cookies()).set("reset_email", email, COOKIE);
  redirect("/reset?step=code");
}

export async function resetFinish(formData: FormData) {
  const c = await cookies();
  const email = c.get("reset_email")?.value;
  if (!email) fail("/reset", "처음부터 다시 해 주세요");
  const pw = String(formData.get("password") ?? "");
  if (pw !== String(formData.get("password2") ?? "")) redirect(`/reset?step=code&err=${encodeURIComponent("두 비밀번호가 달라요")}`);
  try {
    await resetPasswordWithCode(getDb(), email!, pw, String(formData.get("code") ?? ""));
  } catch (e) {
    if (e instanceof RuleError) redirect(`/reset?step=code&err=${encodeURIComponent(e.message)}`);
    throw e;
  }
  c.delete("reset_email");
  await signIn("password", { email, password: pw, redirectTo: "/" });
}
