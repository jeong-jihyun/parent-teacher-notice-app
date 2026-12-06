import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import * as t from "@/db/schema";
import { getViewer, photoStore } from "@/server/viewer";

/** 급식 사진: 같은 기관 사람만 */
export async function GET(_req: Request, ctx: RouteContext<"/api/meal-photo/[id]">) {
  const id = Number((await ctx.params).id);
  const v = await getViewer();
  if (!v || !Number.isInteger(id)) return new Response("Forbidden", { status: 403 });
  const [m] = await getDb().select().from(t.meals).where(eq(t.meals.id, id));
  if (!m?.photoKey || m.orgId !== v.orgId) return new Response("Not found", { status: 404 });
  const data = await photoStore().get(m.photoKey);
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(data), { headers: { "Content-Type": m.photoKey.endsWith(".png") ? "image/png" : "image/jpeg", "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" } });
}
