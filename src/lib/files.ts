/** 알림장 첨부파일 규칙(문서만). 사진·동영상은 사진 동의 확인을 거치는 칸으로만 받는다. */
export const FILE_EXTS = ["pdf", "hwp", "hwpx", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "csv"] as const;
export const MAX_FILES = 5;
export const MAX_FILE_BYTES = 20 * 1024 * 1024;
export const FILE_ACCEPT = FILE_EXTS.map((e) => `.${e}`).join(",");

const MIME: Record<string, string> = {
  pdf: "application/pdf",
  hwp: "application/x-hwp",
  hwpx: "application/hwp+zip",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  txt: "text/plain",
  csv: "text/csv",
};
/** 업로드 허용 형식(확장자로 다시 확인한다) */
export const FILE_MIMES = [...new Set([...Object.values(MIME), "application/octet-stream", "application/haansofthwp", "application/vnd.hancom.hwp", "application/vnd.hancom.hwpx", "application/zip"])];

export const extOf = (name: string) => (name.split(".").pop() ?? "").toLowerCase();
export const fileAllowed = (name: string) => (FILE_EXTS as readonly string[]).includes(extOf(name));
export const mimeFor = (name: string) => MIME[extOf(name)] ?? "application/octet-stream";

export function prettySize(n: number) {
  if (n < 1024) return `${n}B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)}KB`;
  return `${(n / 1024 / 1024).toFixed(1)}MB`;
}

/** 저장소 경로용 안전한 이름(한글 유지) */
export function safeFileName(name: string) {
  const ext = extOf(name);
  const base = name.slice(0, name.length - ext.length - 1).replace(/[^\p{L}\p{N}_\- ]/gu, "").trim().slice(0, 50) || "file";
  return `${base.replace(/\s+/g, "_")}.${ext}`;
}
