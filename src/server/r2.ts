/** Cloudflare R2(동영상) — S3 호환. 키가 없으면 동영상 기능을 숨긴다. */
import { DeleteObjectCommand, GetObjectCommand, HeadBucketCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { VideoStorage } from "./media";

export const r2Ready = () => !!(process.env.R2_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY && process.env.R2_BUCKET);

let client: S3Client | null = null;
function s3() {
  client ??= new S3Client({
    region: "auto",
    endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: process.env.R2_ACCESS_KEY_ID!, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY! },
  });
  return client;
}
const Bucket = () => process.env.R2_BUCKET!;

export const r2Storage: VideoStorage = {
  presignPut: (key, contentType, bytes) =>
    getSignedUrl(s3(), new PutObjectCommand({ Bucket: Bucket(), Key: key, ContentType: contentType, ContentLength: bytes }), { expiresIn: 900 }),
  presignGet: (key) => getSignedUrl(s3(), new GetObjectCommand({ Bucket: Bucket(), Key: key }), { expiresIn: 600 }),
  async size(key) {
    try {
      const h = await s3().send(new HeadObjectCommand({ Bucket: Bucket(), Key: key }));
      return h.ContentLength ?? null;
    } catch {
      return null;
    }
  },
  async read(key, start, end) {
    const r = await s3().send(new GetObjectCommand({ Bucket: Bucket(), Key: key, Range: `bytes=${start}-${end - 1}` }));
    return new Uint8Array(await r.Body!.transformToByteArray());
  },
  async remove(key) {
    await s3().send(new DeleteObjectCommand({ Bucket: Bucket(), Key: key }));
  },
};

/** 최고관리자 화면용 연결 확인: 버킷에 실제로 닿는지 */
export async function r2Check(): Promise<{ ok: boolean; msg: string }> {
  if (!r2Ready()) return { ok: false, msg: "R2 환경변수 4개가 아직 없어요" };
  try {
    await s3().send(new HeadBucketCommand({ Bucket: Bucket() }));
    return { ok: true, msg: `연결됨 (${Bucket()})` };
  } catch (e) {
    const code = (e as { name?: string; $metadata?: { httpStatusCode?: number } }).name ?? "";
    const st = (e as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
    if (st === 403) return { ok: false, msg: "키 권한이 없어요(토큰을 Object Read & Write, dajeong-media로 다시 만들어 주세요)" };
    if (st === 404) return { ok: false, msg: "버킷 이름이 달라요(R2_BUCKET 확인)" };
    return { ok: false, msg: `연결 실패: ${code || st || "알 수 없음"}(Account ID 확인)` };
  }
}
