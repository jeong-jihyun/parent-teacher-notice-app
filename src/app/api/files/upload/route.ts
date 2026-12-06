import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { FILE_MIMES, fileAllowed, MAX_FILE_BYTES } from "@/lib/files";
import { getViewer } from "@/server/viewer";

/** 첨부파일 직접 업로드용 표(토큰) 발급: 그 반에 알림장을 쓸 수 있는 사람만, 문서 형식만, 20MB까지 */
export async function POST(request: Request): Promise<NextResponse> {
  const body = (await request.json()) as HandleUploadBody;
  try {
    const json = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const v = await getViewer();
        const classId = Number(clientPayload);
        if (!v || !v.writable.includes(classId)) throw new Error("이 반에 파일을 올릴 수 없어요");
        if (!pathname.startsWith("files/") || !fileAllowed(pathname)) throw new Error("올릴 수 없는 파일 형식이에요");
        return { allowedContentTypes: FILE_MIMES, maximumSizeInBytes: MAX_FILE_BYTES, addRandomSuffix: true };
      },
      onUploadCompleted: async () => {},
    });
    return NextResponse.json(json);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "업로드 실패" }, { status: 400 });
  }
}
