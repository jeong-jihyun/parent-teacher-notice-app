import { letterResults, resultsCsv } from "@/server/letters";
import { RuleError } from "@/server/orgs";
import { getViewer, scopeOf } from "@/server/viewer";

/** 회신 결과 내려받기(엑셀에서 열리는 CSV) — 선생님·관리자만 */
export async function GET(_req: Request, ctx: RouteContext<"/api/letters/[id]/csv">) {
  const v = await getViewer();
  if (!v) return new Response("Forbidden", { status: 403 });
  try {
    const res = await letterResults(v.db, scopeOf(v), Number((await ctx.params).id));
    const csv = resultsCsv(res, (id) => v.classes.find((c) => c.id === id)?.name ?? "");
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="letter.csv"; filename*=UTF-8''${encodeURIComponent(res.letter.title + " 회신.csv")}`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    if (e instanceof RuleError) return new Response(e.message, { status: 403 });
    throw e;
  }
}
