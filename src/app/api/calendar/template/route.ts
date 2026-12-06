import { NextResponse, type NextRequest } from "next/server";
import { buildTemplate } from "@/server/calendar-xlsx";
import { todayKst } from "@/server/orgs";
import { getViewer, scopeOf } from "@/server/viewer";

/** 일정·주요행사·식단 엑셀 양식 내려받기(선생님·관리자) */
export async function GET(req: NextRequest) {
  const v = await getViewer();
  if (!v) return new NextResponse("로그인이 필요해요", { status: 401 });
  const s = scopeOf(v);
  if (!s.staff) return new NextResponse("선생님·관리자만 내려받을 수 있어요", { status: 403 });
  const q = req.nextUrl.searchParams.get("m") ?? "";
  const month = /^\d{4}-\d{2}$/.test(q) ? q : todayKst().slice(0, 7);
  const names = v.classes.filter((c) => s.writable.includes(c.id)).map((c) => c.name);
  const buf = await buildTemplate(month, names, s.isAdmin);
  const file = `일정_식단_양식_${month}.xlsx`;
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="calendar_${month}.xlsx"; filename*=UTF-8''${encodeURIComponent(file)}`,
      "Cache-Control": "no-store",
    },
  });
}
