/** 시작 화면의 '최고관리자 인증' 칸: 문자·이메일로 인증번호 받기 → 입력 */
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import { channels, requestCode, verifyCode } from "@/server/operator-verify";
import { getUser } from "@/server/viewer";
import { run } from "@/server/form";
import p from "@/ui/panel.module.css";

async function send(formData: FormData) {
  "use server";
  const u = await getUser();
  if (!u) redirect("/login");
  const ch = formData.get("channel") === "sms" ? "sms" : "email";
  await run("/start?verify=1", async () => {
    const to = await requestCode(getDb(), u.id, ch);
    return `${to}(으)로 인증번호를 보냈어요. 10분 안에 입력해 주세요.`;
  });
}

async function verify(formData: FormData) {
  "use server";
  const u = await getUser();
  if (!u) redirect("/login");
  await run("/start", async () => {
    await verifyCode(getDb(), u.id, String(formData.get("code") ?? ""));
    revalidatePath("/", "layout");
    return "최고관리자로 인증됐어요. 아래 최고관리자 메뉴에서 기관을 승인하세요.";
  });
}

export function OperatorVerify({ open }: { open: boolean }) {
  const ch = channels();
  const none = !ch.email && !ch.sms;
  return (
    <section className={p.card}>
      <details open={open}>
        <summary>최고관리자이신가요? 휴대폰·이메일 인증번호로 확인</summary>
        <div className={p.grid} style={{ gridTemplateColumns: "1fr", marginTop: 12 }}>
          <p className={p.muted}>등록된 최고관리자 휴대폰·이메일로 6자리 인증번호를 보내요. 번호를 넣으면 지금 로그인한 계정이 최고관리자가 됩니다.</p>
          {none ? (
            <p className={p.err}>문자·이메일 발송 설정이 아직 끝나지 않았어요.</p>
          ) : (
            <form action={send} className={p.row}>
              {ch.sms && <button className={`${p.btn} ${p.ghost}`} name="channel" value="sms">문자로 받기 ({ch.sms})</button>}
              {ch.email && <button className={`${p.btn} ${p.ghost}`} name="channel" value="email">이메일로 받기 ({ch.email})</button>}
            </form>
          )}
          <form action={verify} className={p.row}>
            <input className={`${p.input} ${p.code}`} name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="123456" required />
            <button className={p.btn}>인증하기</button>
          </form>
        </div>
      </details>
    </section>
  );
}
