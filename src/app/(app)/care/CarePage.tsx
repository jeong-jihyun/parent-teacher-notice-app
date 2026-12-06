import Link from "next/link";
import { careForDay, myCareForms } from "@/server/care";
import { todayKst } from "@/server/orgs";
import { careScopeOf, requireViewer } from "@/server/viewer";
import type { MedicationData, PickupData } from "@/db/schema";
import { CareForm } from "./CareForm";
import { markDoneAction } from "./actions";
import c from "./care.module.css";

const shift = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`;

function Detail({ kind, data }: { kind: "medication" | "pickup"; data: MedicationData | PickupData }) {
  if (kind === "medication") {
    const d = data as MedicationData;
    return <span className={c.muted}>{d.medicine} · {d.dose} · {d.times} · {d.storage}<br />증상: {d.symptom}{d.note ? ` · ${d.note}` : ""}</span>;
  }
  const d = data as PickupData;
  return <span className={c.muted}>{d.method === "보호자" ? "보호자가 데려감" : d.method === "차량" ? "기관 차량" : "기타"} · {d.pickupName}({d.relation}) · {d.phone}{d.time ? ` · ${d.time}` : ""}{d.note ? <><br />{d.note}</> : null}</span>;
}

export async function CarePage({ kind, sp }: { kind: "medication" | "pickup"; sp: Record<string, string | string[] | undefined> }) {
  const v = await requireViewer();
  const s = careScopeOf(v);
  const today = todayKst();
  const label = kind === "medication" ? "투약의뢰서" : "귀가동의서";
  const ok = typeof sp.ok === "string" ? sp.ok : null;
  const err = typeof sp.err === "string" ? sp.err : null;
  const on = (await v.db.query.orgs.findFirst({ where: (o, { eq }) => eq(o.id, v.orgId) }))?.features?.[kind];
  if (!on) {
    return <p className={c.muted}>기관에서 {label} 메뉴를 쓰지 않아요.{s.role === "admin" ? " 기관 관리 → 메뉴 켜기·끄기에서 켤 수 있어요." : ""}</p>;
  }
  if (s.role === "guardian") {
    const mine = await myCareForms(v.db, s, kind);
    return (
      <>
        <CareForm kind={kind} childId={v.child!.id} childName={v.child!.name} guardianTitle={v.child!.guardianTitle} today={today} />
        <section className={c.card}>
          <h2 className={c.h2}>보낸 {label}</h2>
          {!mine.length && <p className={c.muted}>아직 보낸 {label}가 없어요.</p>}
          <ul className={c.list}>
            {mine.map((f) => (
              <li key={f.id} className={`${c.item} ${f.doneAt ? c.done : ""}`}>
                <span><b>{md(f.day)}</b> <span className={`${c.badge} ${f.doneAt ? c.badgeDone : ""}`}>{f.doneAt ? (kind === "medication" ? "투약 완료" : "인계 완료") : "선생님 확인 전"}</span></span>
                <Detail kind={kind} data={f.data} />
                {f.doneAt && <span className={c.muted}>확인: {f.doneName}{f.doneNote ? ` · ${f.doneNote}` : ""}</span>}
              </li>
            ))}
          </ul>
        </section>
      </>
    );
  }
  const day = typeof sp.d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.d) ? sp.d : today;
  const rows = await careForDay(v.db, s, kind, day);
  const base = kind === "medication" ? "/medication" : "/pickup";
  return (
    <>
      <div className={c.dateNav}>
        <Link href={`${base}?d=${shift(day, -1)}`}>‹ 전날</Link>
        <b>{md(day)}{day === today ? " (오늘)" : ""}</b>
        <Link href={`${base}?d=${shift(day, 1)}`}>다음날 ›</Link>
        {day !== today && <Link href={base}>오늘</Link>}
      </div>
      {ok && <p className={c.ok} role="status">{ok}</p>}
      {err && <p className={c.err} role="alert">{err}</p>}
      <section className={c.card}>
        <h2 className={c.h2}>{md(day)} {label} {rows.length}건</h2>
        {!rows.length && <p className={c.muted}>이날 받은 {label}가 없어요. 보호자가 앱에서 보내면 여기에 나와요.</p>}
        <ul className={c.list}>
          {rows.map(({ f, child }) => (
            <li key={f.id} className={`${c.item} ${f.doneAt ? c.done : ""}`}>
              <span><b>{child}</b> {v.classes.find((x) => x.id === f.classId)?.name} <span className={`${c.badge} ${f.doneAt ? c.badgeDone : ""}`}>{f.doneAt ? (kind === "medication" ? "투약 완료" : "인계 완료") : "확인 전"}</span></span>
              <Detail kind={kind} data={f.data} />
              <span className={c.muted}>
                서명: {f.signedName} {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className={c.sig} src={`/api/care-signature/${f.id}`} alt={`${f.signedName} 서명`} style={{ verticalAlign: "middle" }} />
              </span>
              {f.doneAt ? (
                <span className={c.muted}>확인: {f.doneName}{f.doneNote ? ` · ${f.doneNote}` : ""}</span>
              ) : (
                <form action={markDoneAction} className={c.row}>
                  <input type="hidden" name="id" value={f.id} />
                  <input type="hidden" name="d" value={day} />
                  <input type="hidden" name="back" value={kind} />
                  <input className={c.input} name="note" maxLength={200} placeholder={kind === "medication" ? "예: 12:35 먹임" : "예: 16:40 할머니께 인계"} />
                  <button className={`${c.btn} ${c.small}`}>{kind === "medication" ? "투약 완료" : "인계 완료"}</button>
                </form>
              )}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
