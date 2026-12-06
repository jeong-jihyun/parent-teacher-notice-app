import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import * as t from "@/db/schema";
import { getViewer, photoStore } from "@/server/viewer";

/**
 * 정제된(EXIF 제거) 알림장 사진을 비공개 저장소에서 꺼내 준다.
 * 볼 수 있는 사람: 그 반을 볼 수 있는 로그인 사용자, 또는 그 알림장의 개인 링크(?t=토큰)를 가진 사람.
 */
export async function GET(req: Request, ctx: RouteContext<"/api/photos/[key]">) {
  const key = decodeURIComponent((await ctx.params).key);
  const db = getDb();
  const holder = JSON.stringify([{ key }]);
  const [n] = await db
    .select({ id: t.notices.id, classId: t.notices.classId })
    .from(t.notices)
    .where(sql`${t.notices.photos} @> ${holder}::jsonb`);
  if (!n) return new Response("Not found", { status: 404 });

  let ok = false;
  const token = new URL(req.url).searchParams.get("t");
  if (token) {
    const d = await db.select({ id: t.deliveries.id }).from(t.deliveries).where(and(eq(t.deliveries.token, token), eq(t.deliveries.noticeId, n.id)));
    ok = d.length > 0;
  }
  if (!ok) {
    const v = await getViewer();
    ok = !!v && v.classes.some((c) => c.id === n.classId);
  }
  if (!ok) return new Response("Forbidden", { status: 403 });

  const data = await photoStore().get(key);
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(data), {
    headers: {
      "Content-Type": key.endsWith(".png") ? "image/png" : "image/jpeg",
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
