/** 정제된 사진을 비공개 Vercel Blob에 보관한다. 사진은 /api/photos 경로로 권한 확인 후에만 내려준다. */
import { put, get, del } from "@vercel/blob";
import { randomBytes } from "node:crypto";
import type { PhotoStore } from "@/engine/repo";

export class BlobPhotoStore implements PhotoStore {
  constructor(private prefix = "notices") {}

  async put(baseName: string, format: "jpeg" | "png", data: Uint8Array) {
    const ext = format === "jpeg" ? "jpg" : "png";
    const safe = baseName.replace(/[^\p{L}\p{N}_-]/gu, "").slice(0, 40) || "photo";
    const key = `${this.prefix}/${randomBytes(9).toString("base64url")}-${safe}.${ext}`;
    await put(key, Buffer.from(data), {
      access: "private",
      contentType: format === "jpeg" ? "image/jpeg" : "image/png",
      addRandomSuffix: false,
    });
    return key;
  }

  async get(key: string) {
    const r = await get(key, { access: "private" });
    if (!r) return null;
    const buf = await new Response(r.stream).arrayBuffer();
    return new Uint8Array(buf);
  }

  async delete(key: string) {
    await del(key);
  }
}
