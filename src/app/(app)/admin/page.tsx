import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import {
  addChild, addChildrenBulk, addCoAdmin, adminOverview, createClass, createInvite, KIND_LABEL,
  registerGuardianByEmail, registerTeacherByEmail, renameOrg, rehireTeacher, resignTeacher, todayKst,
  setConsent, setFeatures, setTeacherClass, transferOwner,
} from "@/server/orgs";
import { requireViewer } from "@/server/viewer";
import { GB, quotaOf } from "@/server/media";
import { flash, run } from "@/server/form";
import { StaffAvatar } from "@/features/Avatar";
import p from "@/ui/panel.module.css";

export const metadata = { title: "기관 관리 · 다정한 알림장" };

async function adminCtx() {
  const v = await requireViewer();
  if (v.ctx.kind !== "admin") redirect("/");
  return v;
}

async function act(formData: FormData) {
  "use server";
  const v = await adminCtx();
  const db = v.db;
  const org = v.orgId;
  const op = String(formData.get("op"));
  const num = (k: string) => Number(formData.get(k));
  const str = (k: string) => String(formData.get(k) ?? "");
  await run("/admin", async () => {
    let msg = "";
    switch (op) {
      case "class": await createClass(db, v.userId, org, str("name")); msg = "반을 만들었어요"; break;
      case "teacherInvite": msg = `선생님 초대 코드: ${await createInvite(db, v.userId, org, "teacher")}`; break;
      case "guardianInvite": msg = `보호자 초대 코드: ${await createInvite(db, v.userId, org, "guardian", num("childId"))}`; break;
      case "teacherEmail": {
        const r = await registerTeacherByEmail(db, v.userId, org, str("email"), str("name"), str("joinedOn"));
        msg = r === "joined" ? "선생님을 등록했어요. 이제 담당 반을 체크해 주세요." : "선생님을 등록했어요. 그 이메일로 로그인하면 자동으로 들어옵니다.";
        break;
      }
      case "guardianEmail": {
        const r = await registerGuardianByEmail(db, v.userId, org, num("childId"), str("email"));
        msg = r === "joined" ? "보호자를 연결했어요." : "보호자를 등록했어요. 그 이메일로 로그인하면 자동으로 연결됩니다.";
        break;
      }
      case "resign": await resignTeacher(db, v.userId, org, str("teacher"), str("leftOn")); msg = "퇴사 처리했어요. 담당 반과 앱 접근이 해제됐고, 쓴 알림장은 남아 있어요."; break;
      case "rehire": await rehireTeacher(db, v.userId, org, str("teacher"), str("joinedOn")); msg = "재입사 처리했어요. 담당 반을 다시 체크해 주세요."; break;
      case "assign": await setTeacherClass(db, v.userId, org, str("teacher"), num("classId"), str("on") === "1"); msg = "반 배정을 바꿨어요"; break;
      case "rename": msg = `기관 이름을 ‘${await renameOrg(db, v.userId, org, str("name"))}’(으)로 바꿨어요`; break;
      case "child": await addChild(db, v.userId, org, num("classId"), str("name"), str("title") || "보호자", str("ok") === "1"); msg = "아이를 명단에 넣었어요"; break;
      case "bulk": msg = `${await addChildrenBulk(db, v.userId, org, num("classId"), str("text"))}명을 명단에 넣었어요`; break;
      case "consent": await setConsent(db, v.userId, num("childId"), str("ok") === "1", str("note") || "서면 동의서 근거"); msg = "사진 동의를 바꿨어요(기록 남김)"; break;
      case "coadmin": await addCoAdmin(db, v.userId, org, str("teacher"), str("title")); msg = "관리자를 추가했어요"; break;
      case "owner": await transferOwner(db, v.userId, org, str("to")); msg = "대표 관리자를 넘겼어요"; break;
      case "features":
        await setFeatures(db, v.userId, org, { medication: formData.has("medication"), pickup: formData.has("pickup"), attendance: formData.has("attendance") });
        msg = "메뉴 설정을 저장했어요"; break;
    }
    revalidatePath("/", "layout");
    return msg;
  });
}

function Op({ op, children }: { op: string; children: React.ReactNode }) {
  return (
    <form action={act} className={p.row}>
      <input type="hidden" name="op" value={op} />
      {children}
    </form>
  );
}

async function Body({ searchParams }: { searchParams: PageProps<"/admin">["searchParams"] }) {
  const v = await adminCtx();
  const o = await adminOverview(v.db, v.userId, v.orgId);
  const quota = await quotaOf(v.db, v.orgId);
  const fmt = (b: number) => (b >= GB ? `${(b / GB).toFixed(1)}GB` : `${Math.round(b / 1024 ** 2)}MB`);
  const { ok, err } = flash(await searchParams);
  const className = (id: number) => o.classes.find((c) => c.id === id)?.name ?? "";
  const childInvite = new Map(o.openInvites.filter((i) => i.kind === "guardian" && !i.email).map((i) => [i.childId, i.code]));
  const childEmail = new Map(o.openInvites.filter((i) => i.kind === "guardian" && i.email).map((i) => [i.childId, i.email]));
  const teacherCodes = o.openInvites.filter((i) => i.kind === "teacher" && !i.email);
  const pendingTeachers = o.openInvites.filter((i) => i.kind === "teacher" && i.email);
  const f = o.org.features;
  const today = todayKst();
  const host = (await headers()).get("host") ?? "parent-teacher-notice-app.vercel.app";
  const active = o.teachers.filter((x) => x.status === "active");
  const left = o.teachers.filter((x) => x.status === "left");
  return (
    <>
      <p className={p.row} style={{ justifyContent: "space-between" }}>
        <span className={p.muted}>{o.org.name} · {KIND_LABEL[o.org.kind]} · {v.isOperator ? "최고관리자" : o.me.isOwner ? "대표 관리자" : "관리자"}</span>
        {v.isOperator && <Link className={p.back} href="/operator">← 최고관리자 화면</Link>}
      </p>
      <Op op="rename">
        <span className={p.row}>
          <input className={`${p.input} ${p.small}`} style={{ height: 38, flex: "1 1 180px" }} name="name" defaultValue={o.org.name} maxLength={40} required aria-label="기관 이름" />
          <button className={`${p.btn} ${p.small} ${p.ghost}`}>기관 이름 바꾸기</button>
        </span>
      </Op>
      <p className={p.msg} style={{ background: "#eef8f8" }}>
        🔗 우리 기관 전용 입구:{" "}
        {o.org.slug ? <b style={{ userSelect: "all" }}>{`${host}/${o.org.slug}`}</b> : <span className={p.muted}>아직 없어요(최고관리자에게 주소를 정해 달라고 하세요)</span>}
        {o.org.slug && <><br /><span className={p.muted}>이 주소를 선생님·학부모님께 보내면 로그인 후 우리 기관 화면으로 바로 들어와요.</span></>}
      </p>
      <p className={p.muted}>순서: ① 반 만들기 → ② 선생님 등록·담당 반 체크 → ③ 원아 넣기·보호자 등록 → 홈에서 알림장 쓰기</p>
      {ok && <p className={p.msg} role="status">{ok}</p>}
      {err && <p className={p.err} role="alert">{err}</p>}

      <div className={p.grid}>
        <section className={p.card}>
          <h2 className={p.h2}>① 반</h2>
          <ul className={p.list}>
            {o.classes.map((c) => (
              <li key={c.id}>
                <span className={p.grow}>{c.name}</span>
                <span className={p.muted}>아이 {o.kids.filter((k) => k.classId === c.id).length}명</span>
              </li>
            ))}
            {!o.classes.length && <li className={p.muted}>아직 반이 없어요. 먼저 반을 만들어 주세요.</li>}
          </ul>
          <Op op="class">
            <input className={p.input} name="name" placeholder="새 반 이름 (예: 햇살반)" maxLength={20} required />
            <button className={p.btn}>반 만들기</button>
          </Op>
        </section>

        <section className={p.card}>
          <h2 className={p.h2}>② 선생님(입사·퇴사·담당 반)</h2>
          <p className={p.muted}>선생님의 이름과 로그인에 쓸 이메일(카카오·네이버·구글 계정 이메일)을 등록하세요. 그 이메일로 로그인하면 자동으로 이 기관 선생님이 됩니다. 담당 반을 체크하면 그 반에 알림장을 쓸 수 있어요.</p>
          <Op op="teacherEmail">
            <input className={p.input} name="name" placeholder="선생님 이름" maxLength={20} required />
            <input className={p.input} name="email" type="email" placeholder="로그인 이메일" required />
            <label className={p.toggle} style={{ flex: "1 1 160px" }}>입사일 <input className={p.input} name="joinedOn" type="date" defaultValue={today} required /></label>
            <button className={p.btn}>선생님 등록(입사)</button>
          </Op>
          {pendingTeachers.length > 0 && (
            <ul className={p.list}>
              {pendingTeachers.map((i) => (
                <li key={i.code}><span className={p.grow}>{i.displayName} 선생님 <span className={p.muted}>{i.email} · 입사 {i.joinedOn ?? "—"}</span></span><span className={`${p.tag} ${p.tagWarn}`}>첫 로그인 대기</span></li>
              ))}
            </ul>
          )}
          <details>
            <summary>이메일을 모를 때: 초대 코드로 초대</summary>
            <Op op="teacherInvite"><button className={`${p.btn} ${p.ghost}`} style={{ marginTop: 8 }}>선생님 초대 코드 만들기</button></Op>
            {teacherCodes.length > 0 && (
              <p className={p.row}>
                {teacherCodes.map((c) => <span key={c.code} className={p.codeBox}>{c.code}</span>)}
                <span className={p.muted}>(14일 동안 한 번 쓸 수 있어요)</span>
              </p>
            )}
          </details>
          <ul className={p.list}>
            {active.map((tch) => (
              <li key={tch.userId}>
                <StaffAvatar userId={tch.userId} photoKey={tch.photoKey} size={36} />
                <span className={p.grow}>{tch.name} 선생님 <span className={p.muted}>입사 {tch.joinedOn ?? "—"}</span></span>
                {o.classes.map((c) => {
                  const on = tch.classIds.includes(c.id);
                  return (
                    <Op key={c.id} op="assign">
                      <input type="hidden" name="teacher" value={tch.userId} />
                      <input type="hidden" name="classId" value={c.id} />
                      <input type="hidden" name="on" value={on ? "0" : "1"} />
                      <button className={`${p.btn} ${p.small} ${on ? "" : p.ghost}`} aria-pressed={on}>{on ? "✓ " : ""}{c.name}</button>
                    </Op>
                  );
                })}
                <details style={{ flexBasis: "100%" }}>
                  <summary style={{ fontSize: 13, color: "var(--muted)" }}>퇴사 처리</summary>
                  <Op op="resign">
                    <input type="hidden" name="teacher" value={tch.userId} />
                    <label className={p.toggle}>퇴사일 <input className={p.input} name="leftOn" type="date" defaultValue={today} min={tch.joinedOn ?? undefined} required /></label>
                    <button className={`${p.btn} ${p.small} ${p.danger}`}>퇴사 처리</button>
                  </Op>
                  <p className={p.muted}>담당 반·관리자 권한이 해제되고 앱에 들어올 수 없게 돼요. 지금까지 쓴 알림장은 남아요.</p>
                </details>
              </li>
            ))}
            {!active.length && <li className={p.muted}>재직 중인 선생님이 없어요.</li>}
          </ul>
          {left.length > 0 && (
            <details>
              <summary>퇴사한 선생님 {left.length}명</summary>
              <ul className={p.list}>
                {left.map((tch) => (
                  <li key={tch.userId}>
                    <span className={p.grow}>{tch.name} <span className={p.muted}>{tch.joinedOn ?? "—"} ~ {tch.leftOn}</span></span>
                    <Op op="rehire">
                      <input type="hidden" name="teacher" value={tch.userId} />
                      <input className={p.input} style={{ height: 34, flexBasis: 150 }} name="joinedOn" type="date" defaultValue={today} aria-label="재입사일" required />
                      <button className={`${p.btn} ${p.small} ${p.ghost}`}>재입사</button>
                    </Op>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>

        <section className={p.card} style={{ gridColumn: "1 / -1" }}>
          <h2 className={p.h2}>③ 원아(학생) 명단 · 보호자 등록 · 사진 동의</h2>
          {o.classes.length ? (
            <>
              <Op op="child">
                <select className={p.select} name="classId">{o.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                <input className={p.input} name="name" placeholder="아이 이름" maxLength={20} required />
                <input className={p.input} name="title" placeholder="호칭 (어머님·아버님…)" maxLength={10} />
                <label className={p.toggle}><input type="checkbox" name="ok" value="1" /> 사진 동의</label>
                <button className={p.btn}>넣기</button>
              </Op>
              <details>
                <summary>여러 명 한꺼번에 넣기</summary>
                <form action={act} className={p.grid} style={{ gridTemplateColumns: "1fr", marginTop: 8 }}>
                  <input type="hidden" name="op" value="bulk" />
                  <select className={p.select} name="classId">{o.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                  <textarea className={p.input} style={{ height: 140, padding: 12 }} name="text" placeholder={"한 줄에 한 명: 이름, 호칭, 동의(O/X)\n예) 가나다, 어머님, O"} required />
                  <button className={p.btn}>명단 넣기</button>
                </form>
              </details>
              <ul className={p.list}>
                {o.kids.map((k) => (
                  <li key={k.id}>
                    <span className={p.grow}>{k.name} <span className={p.muted}>{className(k.classId)} · {k.guardianTitle}</span></span>
                    {k.linked ? (
                      <span className={p.tag}>보호자 연결됨</span>
                    ) : childEmail.get(k.id) ? (
                      <span className={`${p.tag} ${p.tagWarn}`}>{childEmail.get(k.id)} 첫 로그인 대기</span>
                    ) : (
                      <>
                        <Op op="guardianEmail">
                          <input type="hidden" name="childId" value={k.id} />
                          <input className={`${p.input} ${p.small}`} style={{ height: 34, flexBasis: 180 }} name="email" type="email" placeholder="보호자 로그인 이메일" required />
                          <button className={`${p.btn} ${p.small}`}>보호자 등록</button>
                        </Op>
                        {childInvite.get(k.id) ? (
                          <span className={p.codeBox}>{childInvite.get(k.id)}</span>
                        ) : (
                          <Op op="guardianInvite">
                            <input type="hidden" name="childId" value={k.id} />
                            <button className={`${p.btn} ${p.small} ${p.ghost}`}>코드로</button>
                          </Op>
                        )}
                      </>
                    )}
                    <Op op="consent">
                      <input type="hidden" name="childId" value={k.id} />
                      <input type="hidden" name="ok" value={k.photoOk ? "0" : "1"} />
                      <button className={`${p.btn} ${p.small} ${k.photoOk ? "" : p.danger}`} title="서면 동의서를 근거로 바꿉니다">
                        사진 {k.photoOk ? "동의" : "미동의"}
                      </button>
                    </Op>
                  </li>
                ))}
                {!o.kids.length && <li className={p.muted}>명단이 비어 있어요.</li>}
              </ul>
              <p className={p.muted}>사진 동의 버튼은 서면 동의서를 근거로 바꿀 때 쓰세요. 보호자도 앱에서 직접 바꿀 수 있고, 모든 변경은 기록돼요.</p>
            </>
          ) : (
            <p className={p.muted}>반을 먼저 만들어 주세요.</p>
          )}
        </section>

        <section className={p.card}>
          <h2 className={p.h2}>④ 메뉴 켜기·끄기</h2>
          <form action={act} className={p.grid} style={{ gridTemplateColumns: "1fr" }}>
            <input type="hidden" name="op" value="features" />
            <label className={p.toggle}><input type="checkbox" name="medication" defaultChecked={f.medication} /> 투약의뢰서</label>
            <label className={p.toggle}><input type="checkbox" name="pickup" defaultChecked={f.pickup} /> 귀가동의서</label>
            <label className={p.toggle}><input type="checkbox" name="attendance" defaultChecked={f.attendance} /> 출석부</label>
            <button className={`${p.btn} ${p.ghost}`}>저장</button>
          </form>
          <p className={p.muted}>켜면 홈에 메뉴가 생겨요. 보호자는 앱에서 쓰고(서명), 선생님은 그날 목록에서 확인해요.</p>
        </section>

        <section className={p.card}>
          <h2 className={p.h2}>동영상 저장소</h2>
          {quota ? (
            <p className={p.muted}>
              이번 달: 지급 {fmt(quota.granted)} − 올린 양 {fmt(quota.used)} = 남은 양 <b>{fmt(quota.left)}</b>
              <br />지금까지 저장된 영상 {fmt(quota.stored)} · 매달 1일에 다시 채워져요 · 동영상은 선생님만 올릴 수 있어요.
            </p>
          ) : (
            <p className={p.muted}>지급받지 않은 기관이에요. 사진과 유튜브 링크는 앨범에 바로 올릴 수 있고, 동영상 파일은 최고관리자가 지급해야 올릴 수 있어요.</p>
          )}
        </section>

        <section className={p.card}>
          <h2 className={p.h2}>⑤ 관리자</h2>
          <ul className={p.list}>
            {o.admins.map((a) => (
              <li key={a.userId}>
                <span className={p.grow}>{a.name ?? "이름 없음"} <span className={p.muted}>{a.title ?? ""}</span></span>
                {a.isOwner ? <span className={p.tag}>대표</span> : o.me.isOwner && (
                  <Op op="owner">
                    <input type="hidden" name="to" value={a.userId} />
                    <button className={`${p.btn} ${p.small} ${p.ghost}`}>대표 넘기기</button>
                  </Op>
                )}
              </li>
            ))}
          </ul>
          {o.me.isOwner && active.length > 0 && (
            <Op op="coadmin">
              <select className={p.select} name="teacher">{active.map((tch) => <option key={tch.userId} value={tch.userId}>{tch.name}</option>)}</select>
              <input className={p.input} name="title" placeholder="직함 (원감·행정)" maxLength={10} />
              <button className={`${p.btn} ${p.ghost}`}>관리자로 추가</button>
            </Op>
          )}
        </section>
      </div>
    </>
  );
}

export default function AdminPage(props: PageProps<"/admin">) {
  return (
    <div className={p.inner} style={{ padding: "20px 16px 96px" }}>
      <h1 className={p.h1}>기관 관리</h1>
      <Suspense>
        <Body searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
