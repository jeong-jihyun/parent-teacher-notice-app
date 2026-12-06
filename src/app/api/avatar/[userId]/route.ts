import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import * as t from "@/db/schema";
import { canSeeAvatar } from "@/server/avatar";
import { getViewer, photoStore } from "@/server/viewer";

/** 프로필 사진(권한 확인 후) */
export async function GET(req: Request, ctx: RouteContext<"/api/avatar/[userId]">) {
  const { userId } = await ctx.params;
  const db = getDb();
  const [u] = await db.select({ key: t.users.photoKey }).from(t.users).where(eq(t.users.id, userId));
  if (!u?.key) return new Response("Not found", { status: 404 });
  const v = await getViewer();
  const ok = await canSeeAvatar(db, userId, v ? { userId: v.userId, orgId: v.orgId } : null, new URL(req.url).searchParams.get("t"));
  if (!ok) return new Response("Forbidden", { status: 403 });
  const data = await photoStore().get(u.key);
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(data), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=600", "X-Content-Type-Options": "nosniff" },
  });
}
