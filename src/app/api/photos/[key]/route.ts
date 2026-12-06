import { demo } from "@/lib/demo";

/** 정제된(EXIF 제거) 알림장 사진. 데모 메모리 보관소에서 읽는다 — 사진 저장소 연결 단계에서 권한 확인 후 내보내도록 바꾼다. */
export async function GET(_req: Request, ctx: RouteContext<"/api/photos/[key]">) {
  const { key } = await ctx.params;
  const { photos } = await demo();
  const data = await photos.get(decodeURIComponent(key));
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(data), {
    headers: {
      "Content-Type": key.endsWith(".png") ? "image/png" : "image/jpeg",
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
