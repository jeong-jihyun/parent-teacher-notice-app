import ExcelJS from "exceljs";
import { type NextRequest } from "next/server";
import { ATTEND_LABEL, monthAttendance } from "@/server/care";
import { RuleError } from "@/server/orgs";
import { careScopeOf, getViewer } from "@/server/viewer";

/** 월별 출석부 엑셀(담당 반 선생님·관리자) */
export async function GET(req: NextRequest) {
  const v = await getViewer();
  if (!v) return new Response("로그인이 필요해요", { status: 401 });
  const classId = Number(req.nextUrl.searchParams.get("c"));
  const month = req.nextUrl.searchParams.get("m") ?? "";
  let data;
  try {
    data = await monthAttendance(v.db, careScopeOf(v), classId, month);
  } catch (e) {
    if (e instanceof RuleError) return new Response(e.message, { status: 403 });
    throw e;
  }
  const [y, m] = month.split("-").map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(`${m}월 출석부`);
  const cls = v.classes.find((x) => x.id === classId)?.name ?? "";
  ws.addRow([`${v.orgName} ${cls} ${y}년 ${m}월 출석부`]).font = { bold: true, size: 14 };
  const head = ws.addRow(["이름", ...Array.from({ length: days }, (_, i) => i + 1), "출석", "결석", "지각", "조퇴"]);
  head.font = { bold: true };
  const short = { present: "○", absent: "결", late: "지", early: "조" } as const;
  for (const k of data.kids) {
    const mine = data.rows.filter((r) => r.childId === k.id);
    const cell = (d: number) => {
      const r = mine.find((x) => Number(x.day.slice(8)) === d);
      return r ? short[r.status] : "";
    };
    ws.addRow([k.name, ...Array.from({ length: days }, (_, i) => cell(i + 1)), ...(["present", "absent", "late", "early"] as const).map((s) => mine.filter((r) => r.status === s).length)]);
  }
  ws.addRow([]);
  ws.addRow([`표시: ○ ${ATTEND_LABEL.present} · 결 ${ATTEND_LABEL.absent} · 지 ${ATTEND_LABEL.late} · 조 ${ATTEND_LABEL.early}`]);
  ws.getColumn(1).width = 12;
  for (let i = 2; i <= days + 1; i++) ws.getColumn(i).width = 3.5;
  const buf = await wb.xlsx.writeBuffer();
  const name = `출석부_${cls}_${month}.xlsx`;
  return new Response(new Uint8Array(buf as ArrayBuffer), {
    headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="attendance_${month}.xlsx"; filename*=UTF-8''${encodeURIComponent(name)}`, "Cache-Control": "no-store" },
  });
}
