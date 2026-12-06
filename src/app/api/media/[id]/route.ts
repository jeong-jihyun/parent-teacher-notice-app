import { mediaFor } from "@/server/media";
import { r2Storage } from "@/server/r2";
import { getViewer, mediaScopeOf, photoStore } from "@/server/viewer";

/** 앨범 사진·동영상: 그 반을 볼 수 있는 사람만. 동영상은 10분짜리 서명 주소로 넘긴다. */
export async function GET(_req: Request, ctx: RouteContext<"/api/media/[id]">) {
  const v = await getViewer();
  const id = Number((await ctx.params).id);
  if (!v || !Number.isInteger(id)) return new Response("Forbidden", { status: 403 });
  const m = await mediaFor(v.db, mediaScopeOf(v), id);
  if (!m?.key) return new Response("Not found", { status: 404 });
  if (m.kind === "video") return Response.redirect(await r2Storage.presignGet(m.key), 302);
  if (m.kind !== "photo") return new Response("Not found", { status: 404 });
  const data = await photoStore().get(m.key);
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(data), { headers: { "Content-Type": m.key.endsWith(".png") ? "image/png" : "image/jpeg", "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" } });
}
