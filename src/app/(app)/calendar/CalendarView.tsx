import Link from "next/link";
import { Icon } from "@/ui";
import { CalendarImport } from "./CalendarImport";
import { addEventAction, deleteEventAction, mealPhotoAction, saveMealAction } from "./actions";
import { MealPhotoInput } from "./MealPhotoInput";
import c from "./calendar.module.css";

const WD = ["일", "월", "화", "수", "목", "금", "토"];
const pad = (n: number) => String(n).padStart(2, "0");
const kstDay = (iso: string) => new Date(Date.parse(iso) + 9 * 3_600_000).toISOString().slice(0, 10);

export function monthRange(sel: string) {
  const [y, m] = sel.split("-").map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { y, m, days, first: `${y}-${pad(m)}-01`, last: `${y}-${pad(m)}-${pad(days)}` };
}

export type CalEvent = { id: number; classId: number | null; title: string; startsOn: string; endsOn: string; time: string | null; note: string | null; kind: "event" | "holiday" | "major" };
export type CalMeal = { id: number; day: string; lunch: string | null; snack: string | null; allergy: string | null; photoKey: string | null };
export type CalNotice = { id: number; kind: "notice" | "announcement"; title: string; created: string; unread: boolean };

/** 달력 화면(데이터는 page에서 받아 온다) */
export function CalendarView({
  sel, today, scope: s, classes, events: evs, meals, notices, letters, ok, err,
}: {
  sel: string; today: string; scope: { isAdmin: boolean; staff: boolean; writable: number[] }; classes: { id: number; name: string }[];
  events: CalEvent[]; meals: CalMeal[]; notices: CalNotice[]; letters: { id: number; title: string; deadline: string }[]; ok: string | null; err: string | null;
}) {
  const { y, m, days, first, last } = monthRange(sel);
  const lead = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const prev = m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`;
  const next = m === 12 ? `${y + 1}-01` : `${y}-${pad(m + 1)}`;
  const className = (id: number | null) => (id === null ? "기관 전체" : (classes.find((x) => x.id === id)?.name ?? ""));
  const noticesByDay = new Map<string, typeof notices>();
  for (const n of notices) {
    const d = kstDay(n.created);
    if (d < first || d > last) continue;
    noticesByDay.set(d, [...(noticesByDay.get(d) ?? []), n]);
  }
  const mealByDay = new Map(meals.map((x) => [x.day, x]));
  const evOn = (d: string) => evs.filter((e) => e.startsOn <= d && e.endsOn >= d);

  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => `${y}-${pad(m)}-${pad(i + 1)}`)];
  while (cells.length % 7) cells.push(null);

  const dayEvents = evOn(sel);
  const meal = mealByDay.get(sel);
  const dayNotices = noticesByDay.get(sel) ?? [];
  const writableClasses = classes.filter((x) => s.writable.includes(x.id));
  const [sy, sm, sd] = sel.split("-").map(Number);
  const selLabel = `${sm}월 ${sd}일 (${WD[new Date(Date.UTC(sy, sm - 1, sd)).getUTCDay()]})`;

  return (
    <div className={c.layout}>
      <section className={c.monthCard} aria-label="달력">
        <div className={c.monthHead}>
          <Link href={`/calendar?m=${prev}`} className={c.navBtn} aria-label="이전 달">‹</Link>
          <h2 className={c.monthTitle}>{y}년 {m}월</h2>
          <Link href={`/calendar?m=${next}`} className={c.navBtn} aria-label="다음 달">›</Link>
          <Link href="/calendar" className={c.todayBtn}>오늘</Link>
        </div>
        <div className={c.grid} role="grid">
          {WD.map((w, i) => (
            <div key={w} className={c.wd} data-sun={i === 0 || undefined} data-sat={i === 6 || undefined}>{w}</div>
          ))}
          {cells.map((d, i) =>
            d ? (
              <Link
                key={d}
                href={`/calendar?d=${d}`}
                className={c.cell}
                aria-current={d === sel ? "date" : undefined}
                data-today={d === today || undefined}
                data-sun={i % 7 === 0 || undefined}
                data-holiday={evOn(d).some((e) => e.kind === "holiday") || undefined}
                data-major={evOn(d).some((e) => e.kind === "major") || undefined}
                aria-label={`${Number(d.slice(8))}일`}
              >
                {evOn(d).some((e) => e.kind === "major") && <span className={c.star} aria-hidden="true">★</span>}
                <span className={c.num}>{Number(d.slice(8))}</span>
                <span className={c.dots}>
                  {evOn(d).some((e) => e.kind !== "major") && <i className={c.dEvent} />}
                  {evOn(d).some((e) => e.kind === "major") && <i className={c.dMajor} />}
                  {noticesByDay.has(d) && <i className={c.dNotice} />}
                  {mealByDay.has(d) && <i className={c.dMeal} />}
                  {letters.some((l) => l.deadline === d) && <i className={c.dLetter} />}
                </span>
              </Link>
            ) : (
              <span key={`e${i}`} className={c.empty} />
            ),
          )}
        </div>
        <p className={c.legend}>
          <span>★ 주요행사</span>
          <span><i className={c.dEvent} /> 일정</span>
          <span><i className={c.dNotice} /> 알림장·공지</span>
          <span><i className={c.dMeal} /> 식단</span>
          <span><i className={c.dLetter} /> 통신문 마감</span>
        </p>
      </section>

      <section className={c.dayCard} aria-label={`${selLabel} 내용`}>
        <h2 className={c.dayTitle}>{selLabel}</h2>
        {ok && <p className={c.ok} role="status">{ok}</p>}
        {err && <p className={c.err} role="alert">{err}</p>}

        <h3 className={c.h3}>일정</h3>
        {dayEvents.length ? (
          <ul className={c.list}>
            {dayEvents.map((e) => (
              <li key={e.id} className={c.item} data-holiday={e.kind === "holiday" || undefined} data-major={e.kind === "major" || undefined}>
                <span className={c.itemMain}>
                  <b>{e.kind === "holiday" ? "🏖 " : e.kind === "major" ? "★ 주요행사 · " : ""}{e.title}</b>
                  <small>
                    {className(e.classId)}
                    {e.time ? ` · ${e.time}` : ""}
                    {e.endsOn !== e.startsOn ? ` · ${Number(e.startsOn.slice(5, 7))}/${Number(e.startsOn.slice(8))}~${Number(e.endsOn.slice(5, 7))}/${Number(e.endsOn.slice(8))}` : ""}
                  </small>
                  {e.note && <small>{e.note}</small>}
                </span>
                {(e.classId === null ? s.isAdmin : s.writable.includes(e.classId)) && (
                  <form action={deleteEventAction}>
                    <input type="hidden" name="id" value={e.id} />
                    <input type="hidden" name="d" value={sel} />
                    <button className={c.del} aria-label={`${e.title} 지우기`}>지우기</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className={c.none}>일정이 없어요</p>
        )}
        {s.staff && (s.isAdmin || writableClasses.length > 0) && (
          <>
          <CalendarImport month={sel.slice(0, 7)} />
          <details className={c.box}>
            <summary>+ 이날 일정 하나만 추가</summary>
            <form action={addEventAction} className={c.form}>
              <input type="hidden" name="d" value={sel} />
              <input name="title" className={c.input} placeholder="일정 이름 (예: 과학관 체험학습)" maxLength={60} required />
              <div className={c.row}>
                <label>시작<input type="date" name="startsOn" defaultValue={sel} className={c.input} required /></label>
                <label>끝<input type="date" name="endsOn" defaultValue={sel} className={c.input} /></label>
                <label>시각<input type="time" name="time" className={c.input} /></label>
              </div>
              <select name="classId" className={c.input} defaultValue={s.isAdmin ? "" : String(writableClasses[0]?.id ?? "")}>
                {s.isAdmin && <option value="">기관 전체</option>}
                {(s.isAdmin ? classes : writableClasses).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
              <input name="note" className={c.input} placeholder="메모 (선택)" maxLength={300} />
              {s.isAdmin && <label className={c.check}><input type="checkbox" name="holiday" value="1" /> 휴원·방학(달력에 빨갛게 표시)</label>}
              {s.isAdmin && <label className={c.check}><input type="checkbox" name="major" value="1" /> ★ 주요행사(달력·홈에 크게 표시)</label>}
              <button className={c.btn}>일정 올리기</button>
            </form>
          </details>
          </>
        )}

        {letters.some((l) => l.deadline === sel) && (
          <>
            <h3 className={c.h3}>가정통신문 마감</h3>
            <ul className={c.list}>
              {letters.filter((l) => l.deadline === sel).map((l) => (
                <li key={l.id}>
                  <Link href={`/letters/${l.id}`} className={c.noticeLink}>
                    <span aria-hidden="true">📝</span>
                    <span>{l.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}

        <h3 className={c.h3}>식단</h3>
        {meal ? (
          <div className={c.meal}>
            {meal.photoKey && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/meal-photo/${meal.id}?v=${meal.photoKey.slice(-8)}`} alt={`${selLabel} 급식 사진`} className={c.mealPhoto} loading="lazy" />
            )}
            {meal.lunch && <p><b>점심</b> {meal.lunch}</p>}
            {meal.snack && <p><b>간식</b> {meal.snack}</p>}
            {meal.allergy && <p className={c.allergy}>⚠️ 알레르기: {meal.allergy}</p>}
          </div>
        ) : (
          <p className={c.none}>식단이 없어요</p>
        )}
        {s.staff && (
          <>
            <details className={c.box}>
              <summary>{meal ? "이날 식단 고치기" : "+ 이날 식단 넣기"}</summary>
              <form action={saveMealAction} className={c.form}>
                <input type="hidden" name="d" value={sel} />
                <input name="lunch" className={c.input} placeholder="점심 (예: 현미밥, 미역국, 달걀말이)" defaultValue={meal?.lunch ?? ""} maxLength={300} />
                <input name="snack" className={c.input} placeholder="간식 (예: 고구마, 우유)" defaultValue={meal?.snack ?? ""} maxLength={200} />
                <input name="allergy" className={c.input} placeholder="알레르기 (예: 1.난류 2.우유 5.대두)" defaultValue={meal?.allergy ?? ""} maxLength={100} />
                <button className={c.btn}>저장 (모두 비우면 지워져요)</button>
              </form>
              {meal && (
                <form action={mealPhotoAction} className={c.form}>
                  <input type="hidden" name="d" value={sel} />
                  <MealPhotoInput />
                  <label className={c.check}><input type="checkbox" name="noKids" value="1" required /> 아이가 나오지 않은 급식 사진이에요</label>
                  <button className={c.btn}>급식 사진 올리기</button>
                </form>
              )}
            </details>
            <p className={c.help}>한 달 식단은 위 <b>📊 엑셀로 한꺼번에 올리기</b> 양식의 ‘식단’ 시트에 적어 올리면 돼요.</p>
          </>
        )}

        <h3 className={c.h3}>이날 알림장·공지</h3>
        {dayNotices.length ? (
          <ul className={c.list}>
            {dayNotices.map((n) => (
              <li key={n.id}>
                <Link href={`/${n.kind === "announcement" ? "announcements" : "notices"}/${n.id}`} className={c.noticeLink}>
                  <Icon name={n.kind === "announcement" ? "megaphone" : "book"} size={18} />
                  <span>{n.title}</span>
                  {n.unread && <i className={c.unread}>새 글</i>}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className={c.none}>이날 올라온 글이 없어요</p>
        )}
      </section>
    </div>
  );
}

