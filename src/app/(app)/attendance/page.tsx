import Link from "next/link";
import { Suspense } from "react";
import { attendanceSheet, ATTEND_LABEL, myAbsences, NOTICE_LABEL } from "@/server/care";
import { todayKst } from "@/server/orgs";
import { careScopeOf, requireViewer } from "@/server/viewer";
import { TopBar } from "@/ui";
import { deleteAbsenceAction } from "../care/actions";
import { AbsenceForm, SheetForm } from "./AttendanceForms";
import c from "../care/care.module.css";

export const metadata = { title: "출석부 · 다정한 알림장" };
const shift = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8))}`;

async function Body({ searchParams }: { searchParams: PageProps<"/attendance">["searchParams"] }) {
  const v = await requireViewer();
  const s = careScopeOf(v);
  const sp = await searchParams;
  const today = todayKst();
  const org = await v.db.query.orgs.findFirst({ where: (o, { eq }) => eq(o.id, v.orgId) });
  if (!org?.features?.attendance) return <p className={c.muted}>기관에서 출석부 메뉴를 쓰지 않아요.{s.role === "admin" ? " 기관 관리 → 메뉴 켜기·끄기에서 켤 수 있어요." : ""}</p>;
  const ok = typeof sp.ok === "string" ? sp.ok : null;
  const err = typeof sp.err === "string" ? sp.err : null;

  if (s.role === "guardian") {
    const mine = await myAbsences(v.db, s);
    const notes = Array.isArray(mine) ? [] : mine.notes;
    const marks = Array.isArray(mine) ? [] : mine.marks;
    return (
      <>
        {ok && <p className={c.ok}>{ok}</p>}
        {err && <p className={c.err}>{err}</p>}
        <AbsenceForm childId={v.child!.id} childName={v.child!.name} today={today} />
        <section className={c.card}>
          <h2 className={c.h2}>보낸 알림</h2>
          {!notes.length && <p className={c.muted}>보낸 알림이 없어요.</p>}
          <ul className={c.list}>
            {notes.map((n) => (
              <li key={n.id} className={c.item}>
                <span><b>{md(n.day)}</b> <span className={c.badge}>{NOTICE_LABEL[n.kind]}</span> {n.reason}</span>
                {n.day >= today && (
                  <form action={deleteAbsenceAction}><input type="hidden" name="id" value={n.id} /><button className={`${c.btn} ${c.small} ${c.ghost}`}>알림 지우기</button></form>
                )}
              </li>
            ))}
          </ul>
        </section>
        <section className={c.card}>
          <h2 className={c.h2}>최근 출석</h2>
          {!marks.length && <p className={c.muted}>아직 기록이 없어요.</p>}
          <p className={c.muted}>{marks.map((m) => `${md(m.day)} ${ATTEND_LABEL[m.status]}`).join(" · ")}</p>
        </section>
      </>
    );
  }

  const classes = v.classes.filter((x) => s.writable.includes(x.id));
  if (!classes.length) return <p className={c.muted}>담당 반이 없어요. 관리자가 반을 배정하면 출석부를 쓸 수 있어요.</p>;
  const cls = classes.find((x) => String(x.id) === sp.c) ?? classes[0];
  const day = typeof sp.d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.d) ? sp.d : today;
  const sheet = await attendanceSheet(v.db, s, cls.id, day);
  const q = (d: string) => `/attendance?c=${cls.id}&d=${d}`;
  const counts = Object.entries(ATTEND_LABEL).map(([k, l]) => `${l} ${sheet.filter((x) => x.mark?.status === k).length}`).join(" · ");
  return (
    <>
      {classes.length > 1 && (
        <div className={c.dateNav}>{classes.map((x) => <Link key={x.id} href={`/attendance?c=${x.id}&d=${day}`} aria-current={x.id === cls.id || undefined} style={x.id === cls.id ? { background: "var(--teal)", color: "#fff" } : undefined}>{x.name}</Link>)}</div>
      )}
      <div className={c.dateNav}>
        <Link href={q(shift(day, -1))}>‹ 전날</Link>
        <b>{cls.name} · {md(day)}{day === today ? " (오늘)" : ""}</b>
        <Link href={q(shift(day, 1))}>다음날 ›</Link>
        {day !== today && <Link href={q(today)}>오늘</Link>}
        <a href={`/api/attendance/xlsx?c=${cls.id}&m=${day.slice(0, 7)}`} download style={{ marginLeft: "auto" }}>📊 {Number(day.slice(5, 7))}월 엑셀</a>
      </div>
      <p className={c.muted}>{counts} · 보호자 알림 {sheet.filter((x) => x.notice).length}건</p>
      <SheetForm
        key={`${cls.id}-${day}`}
        classId={cls.id}
        day={day}
        future={day > today}
        kids={sheet.map((k) => ({ id: k.id, name: k.name, status: k.mark?.status ?? null, note: k.mark?.note ?? null, notice: k.notice ? { kind: k.notice.kind, reason: k.notice.reason } : null }))}
      />
    </>
  );
}

export default function AttendancePage(props: PageProps<"/attendance">) {
  return (
    <>
      <TopBar title="출석부" back="/" />
      <div className={c.page}>
        <Suspense fallback={<div style={{ minHeight: 300 }} />}>
          <Body searchParams={props.searchParams} />
        </Suspense>
      </div>
    </>
  );
}
