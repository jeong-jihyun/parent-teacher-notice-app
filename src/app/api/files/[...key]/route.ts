import { and, eq, sql } from "drizzle-orm";
import { get } from "@vercel/blob";
import { getDb } from "@/db";
import * as t from "@/db/schema";
import { getViewer } from "@/server/viewer";

/** 첨부파일 내려받기: 그 반을 볼 수 있는 로그인 사용자, 또는 그 알림장 개인 링크(?t=토큰) 소지자만 */
export async function GET(req: Request, ctx: RouteContext<"/api/files/[...key]">) {
  const key = (await ctx.params).key.map(decodeURIComponent).join("/");
  if (!key.startsWith("files/")) return new Response("Not found", { status: 404 });
  const db = getDb();
  const [n] = await db
    .select({ id: t.notices.id, classId: t.notices.classId, files: t.notices.files })
    .from(t.notices)
    .where(sql`${t.notices.files} @> ${JSON.stringify([{ key }])}::jsonb`);
  const f = n?.files.find((x) => x.key === key);
  if (!n || !f) return new Response("Not found", { status: 404 });
  let ok = false;
  const token = new URL(req.url).searchParams.get("t");
  if (token) ok = (await db.select({ id: t.deliveries.id }).from(t.deliveries).where(and(eq(t.deliveries.token, token), eq(t.deliveries.noticeId, n.id)))).length > 0;
  if (!ok) {
    const v = await getViewer();
    ok = !!v && v.classes.some((c) => c.id === n.classId);
  }
  if (!ok) return new Response("Forbidden", { status: 403 });
  const r = await get(key, { access: "private" });
  if (!r) return new Response("Not found", { status: 404 });
  return new Response(r.stream, {
    headers: {
      "Content-Type": f.type || "application/octet-stream",
      "Content-Disposition": `attachment; filename="file"; filename*=UTF-8''${encodeURIComponent(f.name)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
