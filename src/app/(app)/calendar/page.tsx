import { Suspense } from "react";
import { eventsBetween, mealsBetween } from "@/server/calendar";
import { requireViewer, scopeOf } from "@/server/viewer";
import { listNotices } from "@/lib/views";
import { listLetters } from "@/server/letters";
import { todayKst } from "@/server/orgs";
import { CalendarView, monthRange } from "./CalendarView";
import c from "./calendar.module.css";

export const metadata = { title: "일정 · 다정한 알림장" };


async function Body({ searchParams }: { searchParams: PageProps<"/calendar">["searchParams"] }) {
  const v = await requireViewer();
  const s = scopeOf(v);
  const sp = await searchParams;
  const today = todayKst();
  const sel = typeof sp.d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.d) ? sp.d : typeof sp.m === "string" && /^\d{4}-\d{2}$/.test(sp.m) ? `${sp.m}-01` : today;
  const { first, last } = monthRange(sel);

  const [evs, meals, notices, letters] = await Promise.all([eventsBetween(v.db, s, first, last), mealsBetween(v.db, v.orgId, first, last), listNotices(v.ctx.kind === "guardian" ? "parent" : "teacher"), listLetters(v.db, s)]);
  return (
    <CalendarView
      sel={sel}
      today={today}
      scope={{ isAdmin: s.isAdmin, staff: s.staff, writable: s.writable }}
      classes={v.classes}
      events={evs}
      meals={meals.map((x) => ({ id: x.id, day: x.day, lunch: x.lunch, snack: x.snack, allergy: x.allergy, photoKey: x.photoKey }))}
      notices={notices.map((n) => ({ id: n.id, kind: n.kind, title: n.title, created: n.created, unread: n.unread }))}
      letters={letters.filter((l) => l.deadline >= first && l.deadline <= last).map((l) => ({ id: l.id, title: l.title, deadline: l.deadline }))}
      ok={typeof sp.ok === "string" ? sp.ok : null}
      err={typeof sp.err === "string" ? sp.err : null}
    />
  );
}

export default function CalendarPage(props: PageProps<"/calendar">) {
  return (
    <div className={c.page}>
      <h1 className={c.title}>일정</h1>
      <Suspense fallback={<div style={{ minHeight: 400 }} />}>
        <Body searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
