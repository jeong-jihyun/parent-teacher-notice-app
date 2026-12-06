import sharp from "sharp";
import { NoticeError } from "./errors";

export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
export const MAX_SIDE = 1280;

export type CleanPhoto = { data: Uint8Array; format: "jpeg" | "png"; width: number; height: number };

/**
 * 알림장 사진 정제: JPEG/PNG·8MB 이하만 허용, 위치·기기 정보(EXIF 등 메타데이터) 제거, 긴 변 1280px 이하로 축소.
 * sharp는 출력 시 메타데이터를 기본으로 버린다(withMetadata를 쓰지 않음).
 * 기존 엔진과 달리 EXIF의 회전 정보를 먼저 픽셀에 반영해, 메타데이터를 지운 뒤에도 사진이 눕지 않게 한다.
 */
export async function cleanPhoto(name: string, data: Uint8Array): Promise<CleanPhoto> {
  if (data.byteLength > MAX_PHOTO_BYTES) {
    throw new NoticeError("PHOTO_TOO_LARGE", `사진이 너무 큽니다(8MB 초과): ${name}`);
  }
  let format: string | undefined;
  try {
    const meta = await sharp(data).metadata();
    format = meta.format;
    if (format === "jpeg" || format === "png") await sharp(data).stats(); // 픽셀까지 읽어 손상 파일 확인
  } catch {
    throw new NoticeError("UNSUPPORTED_PHOTO_TYPE", `사진으로 읽을 수 없습니다: ${name}`);
  }
  if (format !== "jpeg" && format !== "png") {
    throw new NoticeError("UNSUPPORTED_PHOTO_TYPE", `JPEG·PNG만 가능합니다: ${name}`);
  }

  let img = sharp(data).rotate().resize(MAX_SIDE, MAX_SIDE, { fit: "inside", withoutEnlargement: true });
  img = format === "jpeg" ? img.jpeg({ quality: 85 }) : img.png();
  const { data: out, info } = await img.toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(out), format, width: info.width, height: info.height };
}

/** 파일 이름에서 확장자를 뺀 기본 이름(경로 제거, 안전한 문자만). */
export function baseName(name: string): string {
  const file = name.split(/[\\/]/).pop() ?? "photo";
  const stem = file.replace(/\.[^.]*$/, "") || "photo";
  return stem.replace(/[^\p{L}\p{N}_-]+/gu, "_").slice(0, 60);
}
