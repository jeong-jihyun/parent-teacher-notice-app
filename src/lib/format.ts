const TZ = "Asia/Seoul";

function kstParts(d: Date) {
  const p = new Intl.DateTimeFormat("ko-KR", { timeZone: TZ, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit", hour12: false, weekday: "long" }).formatToParts(d);
  const get = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  return { y: +get("year"), m: +get("month"), d: +get("day"), h: +get("hour") % 24, min: get("minute"), wd: get("weekday") };
}

const dayKey = (x: ReturnType<typeof kstParts>) => x.y * 10000 + x.m * 100 + x.d;

/** "오늘 오전 9:20" / "어제 오후 5:30" / "11월 28일" */
export function relTime(iso: string, now = new Date()) {
  const a = kstParts(new Date(iso));
  const n = kstParts(now);
  const ampm = `${a.h < 12 ? "오전" : "오후"} ${a.h % 12 || 12}:${a.min}`;
  const diff = Math.round((Date.UTC(n.y, n.m - 1, n.d) - Date.UTC(a.y, a.m - 1, a.d)) / 86400000);
  if (dayKey(a) === dayKey(n)) return `오늘 ${ampm}`;
  if (diff === 1) return `어제 ${ampm}`;
  return `${a.m}월 ${a.d}일`;
}

/** "11월 28일 금요일" */
export function longDate(iso: string) {
  const a = kstParts(new Date(iso));
  return `${a.m}월 ${a.d}일 ${a.wd}`;
}

/** "2025년 11월 28일" */
export function fullDate(iso: string) {
  const a = kstParts(new Date(iso));
  return `${a.y}년 ${a.m}월 ${a.d}일`;
}

/** "11월 28일 09:45" */
export function stamp(iso: string) {
  const a = kstParts(new Date(iso));
  return `${a.m}월 ${a.d}일 ${String(a.h).padStart(2, "0")}:${a.min}`;
}

export function greeting(now = new Date()) {
  const h = kstParts(now).h;
  if (h < 11) return "좋은 아침이에요,";
  if (h < 17) return "좋은 오후예요,";
  return "편안한 저녁이에요,";
}

/** 이름에서 성을 뺀 부르는 이름: 김지우 → 지우 */
export const givenName = (name: string) => (name.length === 3 ? name.slice(1) : name);

/** "김하늘" → "김하늘 선생님". 이미 "선생님"으로 끝나면 그대로 */
export const asTeacher = (name: string | null | undefined) => (name ?? "").trim().endsWith("선생님") ? (name ?? "").trim() : `${(name ?? "").trim()} 선생님`;
