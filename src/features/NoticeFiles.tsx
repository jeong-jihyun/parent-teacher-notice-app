import { extOf, prettySize } from "@/lib/files";
import s from "@/app/(app)/screens.module.css";

const ICON: Record<string, string> = { pdf: "📕", hwp: "📘", hwpx: "📘", doc: "📘", docx: "📘", xls: "📗", xlsx: "📗", csv: "📗", ppt: "📙", pptx: "📙", txt: "📄" };

/** 첨부파일 목록(누르면 내려받기). token은 개인 링크로 볼 때 권한용 */
export function NoticeFiles({ files, token }: { files: { key: string; name: string; size: number }[]; token?: string }) {
  if (!files.length) return null;
  return (
    <section className={s.files} aria-label="첨부파일">
      <p className={s.filesTitle}>첨부파일 {files.length}개</p>
      <ul>
        {files.map((f) => (
          <li key={f.key}>
            <a href={`/api/files/${f.key.split("/").map(encodeURIComponent).join("/")}${token ? `?t=${token}` : ""}`} download={f.name}>
              <span aria-hidden="true">{ICON[extOf(f.name)] ?? "📄"}</span>
              <b>{f.name}</b>
              <small>{prettySize(f.size)}</small>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
