import { careFormFor } from "@/server/care";
import { BlobPhotoStore } from "@/server/blob-store";
import { careScopeOf, getViewer } from "@/server/viewer";

/** 투약·귀가 서명 그림: 쓴 보호자, 그 반 선생님, 관리자만 */
export async function GET(_req: Request, ctx: RouteContext<"/api/care-signature/[id]">) {
  const v = await getViewer();
  if (!v) return new Response("Unauthorized", { status: 401 });
  const f = await careFormFor(v.db, careScopeOf(v), Number((await ctx.params).id));
  if (!f?.signatureKey) return new Response("Not found", { status: 404 });
  const data = await new BlobPhotoStore("care").get(f.signatureKey);
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(data), { headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=300" } });
}
