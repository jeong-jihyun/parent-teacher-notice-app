import { eq } from "drizzle-orm";
import * as t from "@/db/schema";
import { getLetter } from "@/server/letters";
import { getViewer, photoStore, scopeOf } from "@/server/viewer";

/** 서명 그림: 그 통신문을 볼 수 있는 교직원, 또는 서명한 보호자 본인만 */
export async function GET(_req: Request, ctx: RouteContext<"/api/signature/[id]">) {
  const v = await getViewer();
  const id = Number((await ctx.params).id);
  if (!v || !Number.isInteger(id)) return new Response("Forbidden", { status: 403 });
  const [r] = await v.db.select().from(t.letterReplies).where(eq(t.letterReplies.id, id));
  if (!r?.signatureKey) return new Response("Not found", { status: 404 });
  const s = scopeOf(v);
  const l = await getLetter(v.db, s, r.letterId);
  const ok = !!l && (s.staff || r.userId === v.userId);
  if (!ok) return new Response("Forbidden", { status: 403 });
  const data = await photoStore().get(r.signatureKey);
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(data), { headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=600", "X-Content-Type-Options": "nosniff" } });
}
