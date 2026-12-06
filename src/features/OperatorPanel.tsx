/** 최고관리자 화면: 승인 대기·기관 직접 등록·기관 관리로 들어가기 */
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb } from "@/db";
import type { OrgKind } from "@/db/schema";
import { createOrgDirect, decideOrg, KIND_LABEL, listOrgsForOperator, renameOrg } from "@/server/orgs";
import { CTX_COOKIE, getUser } from "@/server/viewer";
import { GB, grantMedia, grantsOverview, MAX_GRANTS, revokeMedia } from "@/server/media";
import { r2Check } from "@/server/r2";
import { cleanSlug, setOrgSlug } from "@/server/org-slug";
import { headers } from "next/headers";
import { run } from "@/server/form";
import { DemoAccounts } from "./DemoAccounts";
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
    const slugIn = String(formData.get("slug") ?? "");
    if (slugIn.trim()) cleanSlug(slugIn); // 주소부터 확인(틀리면 기관도 만들지 않음)
    const id = await createOrgDirect(getDb(), u.id, String(formData.get("name") ?? ""), String(formData.get("kind")) as OrgKind, String(formData.get("owner") ?? ""));
    const slug = slugIn.trim() ? await setOrgSlug(getDb(), u.id, id, slugIn) : null;
    revalidatePath("/", "layout");
    return `기관을 등록했어요.${slug ? ` 전용 입구: /${slug}` : ""} 아래 목록에서 ‘관리하기’를 눌러 반·선생님·원아를 등록하세요.`;
  });
}

async function saveSlug(formData: FormData) {
  "use server";
  const u = await getUser();
  if (!u) redirect("/login");
  await run(back(formData), async () => {
    const orgId = Number(formData.get("orgId"));
    const name = await renameOrg(getDb(), u.id, orgId, String(formData.get("name") ?? ""));
    const slug = await setOrgSlug(getDb(), u.id, orgId, String(formData.get("slug") ?? ""));
    revalidatePath("/", "layout");
    return `${name} 정보를 저장했어요.${slug ? ` 전용 입구: /${slug}` : ""}`;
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

async function grant(formData: FormData) {
  "use server";
  const u = await getUser();
  if (!u) redirect("/login");
  await run(back(formData), async () => {
    const orgId = Number(formData.get("orgId"));
    if (formData.get("revoke") === "1") {
      await revokeMedia(getDb(), u.id, orgId);
      revalidatePath("/", "layout");
      return "동영상 저장소를 회수했어요. 이미 올린 영상은 그대로 볼 수 있어요.";
    }
    await grantMedia(getDb(), u.id, orgId, Number(formData.get("gb")));
    revalidatePath("/", "layout");
    return "동영상 저장소를 지급했어요. 그 기관 선생님은 앨범에서 동영상을 올릴 수 있어요.";
  });
}

const fmt = (b: number) => (b >= GB ? `${(b / GB).toFixed(1)}GB` : `${Math.round(b / 1024 ** 2)}MB`);

const STATUS: Record<string, string> = { pending: "승인 대기", active: "이용 중", rejected: "반려", suspended: "정지" };

export async function OperatorPanel({ backTo }: { backTo: string }) {
  const orgs = await listOrgsForOperator(getDb());
  const host = (await headers()).get("host") ?? "parent-teacher-notice-app.vercel.app";
  const pending = orgs.filter((o) => o.status === "pending");
  const active = orgs.filter((o) => o.status === "active");
  const others = orgs.filter((o) => o.status !== "pending" && o.status !== "active");
  const [media, r2] = await Promise.all([grantsOverview(getDb()), r2Check()]);
  const ungranted = active.filter((o) => !media.rows.some((r) => r.orgId === o.id));
  const poolLeft = media.pool - media.granted;
  return (
    <div className={p.grid}>
      <DemoAccounts />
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
          <input className={p.input} name="slug" placeholder="전용 입구 주소 (선택, 영어: haessal)" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
          <button className={p.btn}>기관 등록</button>
        </form>
      </section>

      <section className={p.card} style={{ gridColumn: "1 / -1" }}>
        <h2 className={p.h2}>④ 동영상 저장소(R2) {media.rows.length}/{MAX_GRANTS}곳</h2>
        <p className={p.muted}>
          연결 상태: <b style={{ color: r2.ok ? "var(--teal-strong)" : "var(--danger)" }}>{r2.ok ? "✓ " : "✕ "}{r2.msg}</b>
          <br />전체 {fmt(media.pool)} 중 {fmt(media.granted)} 지급 · 남은 {fmt(poolLeft)} · 지금까지 저장된 영상 {fmt(media.storedAll)}
          <br />기관마다 ‘매달 올릴 수 있는 양’을 나눠 줘요. 매달 1일에 다시 채워지고, 선생님만 올릴 수 있어요.
        </p>
        <ul className={p.list}>
          {media.rows.map((r) => (
            <li key={r.orgId}>
              <span className={p.grow}>
                {r.name}
                <br />
                <span className={p.muted}>지급 {fmt(r.quota.granted)} − 이번 달 올린 양 {fmt(r.quota.used)} = 남은 양 <b>{fmt(r.quota.left)}</b></span>
              </span>
              <form action={grant} className={p.row}>
                <input type="hidden" name="orgId" value={r.orgId} />
                <input type="hidden" name="back" value={backTo} />
                <input className={p.input} style={{ width: 80 }} name="gb" type="number" min="0.5" step="0.5" defaultValue={r.monthlyBytes / GB} aria-label="GB" />
                <button className={`${p.btn} ${p.small}`}>바꾸기</button>
                <button className={`${p.btn} ${p.small} ${p.danger}`} name="revoke" value="1">회수</button>
              </form>
            </li>
          ))}
          {!media.rows.length && <li className={p.muted}>아직 지급한 기관이 없어요.</li>}
        </ul>
        {media.rows.length < MAX_GRANTS && ungranted.length > 0 && (
          <form action={grant} className={p.row}>
            <input type="hidden" name="back" value={backTo} />
            <select className={p.select} name="orgId" aria-label="기관">
              {ungranted.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
            <input className={p.input} style={{ width: 90 }} name="gb" type="number" min="0.5" step="0.5" max={poolLeft / GB} defaultValue={Math.min(5, poolLeft / GB)} aria-label="매달 GB" />
            <span className={p.muted}>GB/월</span>
            <button className={`${p.btn} ${p.small}`}>지급</button>
          </form>
        )}
      </section>

      <p className={p.muted} style={{ gridColumn: "1 / -1" }}>
        <Link className={p.back} href="/operator/templates">메일·문자 템플릿 미리보기 →</Link>
      </p>
      <section className={p.card} style={{ gridColumn: "1 / -1" }}>
        <h2 className={p.h2}>③ 이용 중인 기관 {active.length}곳</h2>
        <p className={p.muted}>‘관리하기’를 누르면 그 기관의 관리 화면으로 들어가서 반 만들기, 선생님 등록, 원아 명단·보호자 등록을 할 수 있어요.</p>
        <ul className={p.list}>
          {active.map((o) => (
            <li key={o.id} style={{ flexWrap: "wrap" }}>
              <span className={p.grow}>
                {o.name} <span className={p.tag}>{KIND_LABEL[o.kind]}</span>
                <br />
                <span className={p.muted}>
                  전용 입구: {o.slug ? <a href={`/${o.slug}`} target="_blank" rel="noreferrer">{`${host}/${o.slug}`}</a> : "아직 없음"}
                </span>
              </span>
              <form action={manage}>
                <input type="hidden" name="orgId" value={o.id} />
                <button className={`${p.btn} ${p.small}`}>관리하기</button>
              </form>
              <form action={saveSlug} className={p.row} style={{ flexBasis: "100%" }}>
                <input type="hidden" name="orgId" value={o.id} />
                <input type="hidden" name="back" value={backTo} />
                <input className={`${p.input} ${p.small}`} style={{ height: 36, flex: "1 1 140px", minWidth: 0 }} name="name" defaultValue={o.name} maxLength={40} required aria-label={`${o.name} 이름`} />
                <span className={p.muted}>/</span>
                <input className={`${p.input} ${p.small}`} style={{ height: 36, flex: "1 1 120px", minWidth: 0 }} name="slug" defaultValue={o.slug ?? ""} placeholder="주소 이름 (영어: haessal)" autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-label={`${o.name} 전용 입구 주소`} />
                <button className={`${p.btn} ${p.small} ${p.ghost}`}>이름·주소 저장</button>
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
