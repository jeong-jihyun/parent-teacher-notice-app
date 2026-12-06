/** 서버 액션 결과를 쿼리스트링으로 돌려주는 작은 도우미(폼이 JS 없이도 동작하게). */
import { redirect } from "next/navigation";
import { RuleError } from "./orgs";

export async function run(back: string, fn: () => Promise<string | void>): Promise<never> {
  let msg: string | void;
  try {
    msg = await fn();
  } catch (e) {
    if (e instanceof RuleError) redirect(`${back}${back.includes("?") ? "&" : "?"}err=${encodeURIComponent(e.message)}`);
    throw e;
  }
  redirect(`${back}${back.includes("?") ? "&" : "?"}${msg ? `ok=${encodeURIComponent(msg)}` : ""}`);
}

export function flash(sp: Record<string, string | string[] | undefined>) {
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  return { ok: one(sp.ok), err: one(sp.err) };
}
