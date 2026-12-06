/** 최고관리자 화면: 승인 대기·기관 직접 등록·기관 관리로 들어가기 */
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import type { OrgKind } from "@/db/schema";
import { createOrgDirect, decideOrg, KIND_LABEL, listOrgsForOperator } from "@/server/orgs";
import { CTX_COOKIE, getUser } from "@/server/viewer";
import { run } from "@/server/form";
import p from "@/ui/panel.module.css";

const back = (fd: FormData) => (String(fd.get("back") ?? "/operator").startsWith("/") ? String(fd.get("back")) : "/operator");

async function decide(formData: FormData) {
  "use server";
  const u = await getUser();
  if (!u) redirect("/login");
  const approve = formData.get("approve") === "1";
  await run(back(formData), async () => {
    await decideOrg(getDb(), u.id, Number(formData.get("orgId")), approve);
    revalidatePath("/", "layout");
    return approve ? "승인했어요. 아래 기관 목록에서 ‘관리하기’를 누르면 반·선생님·원아를 등록할 수 있어요." : "반려했어요";
  });
}

async function createOrg(formData: FormData) {
  "use server";
  const u = await getUser();
  if (!u) redirect("/login");
  await run(back(formData), async () => {
    await createOrgDirect(getDb(), u.id, String(formData.get("name") ?? ""), String(formData.get("kind")) as OrgKind, String(formData.get("owner") ?? ""));
    revalidatePath("/", "layout");
    return "기관을 등록했어요. 아래 목록에서 ‘관리하기’를 눌러 반·선생님·원아를 등록하세요.";
  });
}

async function manage(formData: FormData) {
  "use server";
  const u = await getUser();
  if (!u) redirect("/login");
  (await cookies()).set(CTX_COOKIE, `admin:${Number(formData.get("orgId"))}`, { path: "/", sameSite: "lax", httpOnly: true, secure: true, maxAge: 60 * 60 * 24 * 180 });
  revalidatePath("/", "layout");
  redirect("/admin");
}

const STATUS: Record<string, string> = { pending: "승인 대기", active: "이용 중", rejected: "반려", suspended: "정지" };

export async function OperatorPanel({ backTo }: { backTo: string }) {
  const orgs = await listOrgsForOperator(getDb());
  const pending = orgs.filter((o) => o.status === "pending");
  const active = orgs.filter((o) => o.status === "active");
  const others = orgs.filter((o) => o.status !== "pending" && o.status !== "active");
  return (
    <div className={p.grid}>
      <section className={p.card}>
        <h2 className={p.h2}>① 승인 대기 {pending.length}건</h2>
        <p className={p.muted}>기관 대표가 신청한 기관이에요. 승인하면 신청한 사람이 그 기관의 대표 관리자가 됩니다.</p>
        <ul className={p.list}>
          {pending.map((o) => (
            <li key={o.id}>
              <span className={p.grow}>
                {o.name} <span className={p.tag}>{KIND_LABEL[o.kind]}</span>
                <br />
                <span className={p.muted}>신청: {o.requester ?? "이름 없음"}</span>
              </span>
              <form action={decide} className={p.row}>
                <input type="hidden" name="orgId" value={o.id} />
                <input type="hidden" name="back" value={backTo} />
                <button className={`${p.btn} ${p.small}`} name="approve" value="1">승인</button>
                <button className={`${p.btn} ${p.small} ${p.danger}`} name="approve" value="0">반려</button>
              </form>
            </li>
          ))}
          {!pending.length && <li className={p.muted}>새 신청이 없어요.</li>}
        </ul>
      </section>

      <section className={p.card}>
        <h2 className={p.h2}>② 기관 직접 등록</h2>
        <p className={p.muted}>신청을 기다리지 않고 바로 등록해요. 대표 관리자 이메일을 넣으면 그 사람이 그 이메일 계정으로 로그인할 때 자동으로 대표 관리자가 됩니다. 비워 두면 최고관리자가 직접 관리해요.</p>
        <form action={createOrg} className={p.grid} style={{ gridTemplateColumns: "1fr" }}>
          <input type="hidden" name="back" value={backTo} />
          <input className={p.input} name="name" placeholder="기관 이름 (예: 햇살어린이집)" minLength={2} maxLength={40} required />
          <select className={p.select} name="kind" defaultValue="daycare">
            {Object.entries(KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <input className={p.input} name="owner" type="email" placeholder="대표 관리자 이메일 (선택)" />
          <button className={p.btn}>기관 등록</button>
        </form>
      </section>

      <p className={p.muted} style={{ gridColumn: "1 / -1" }}>
        <a className={p.back} href="/operator/templates">메일·문자 템플릿 미리보기 →</a>
      </p>
      <section className={p.card} style={{ gridColumn: "1 / -1" }}>
        <h2 className={p.h2}>③ 이용 중인 기관 {active.length}곳</h2>
        <p className={p.muted}>‘관리하기’를 누르면 그 기관의 관리 화면으로 들어가서 반 만들기, 선생님 등록, 원아 명단·보호자 등록을 할 수 있어요.</p>
        <ul className={p.list}>
          {active.map((o) => (
            <li key={o.id}>
              <span className={p.grow}>{o.name}</span>
              <span className={p.tag}>{KIND_LABEL[o.kind]}</span>
              <form action={manage}>
                <input type="hidden" name="orgId" value={o.id} />
                <button className={`${p.btn} ${p.small}`}>관리하기</button>
              </form>
            </li>
          ))}
          {others.map((o) => (
            <li key={o.id}>
              <span className={p.grow}>{o.name}</span>
              <span className={`${p.tag} ${p.tagOff}`}>{STATUS[o.status]}</span>
            </li>
          ))}
          {!active.length && !others.length && <li className={p.muted}>아직 없어요.</li>}
        </ul>
      </section>
    </div>
  );
}
