"use client";

/** 첨부파일(문서) 칸: 고르면 바로 비공개 저장소로 올리고 진행률을 보여 준다 */
import { upload } from "@vercel/blob/client";
import { useRef, useState } from "react";
import { extOf, FILE_ACCEPT, fileAllowed, MAX_FILE_BYTES, MAX_FILES, mimeFor, prettySize, safeFileName } from "@/lib/files";
import { Icon } from "@/ui/Icon";
import s from "./compose.module.css";

export type AttachItem = { id: string; name: string; size: number; key?: string; existing?: boolean; progress: number; error?: string };

const ICON: Record<string, string> = { pdf: "📕", hwp: "📘", hwpx: "📘", doc: "📘", docx: "📘", xls: "📗", xlsx: "📗", csv: "📗", ppt: "📙", pptx: "📙", txt: "📄" };
let seq = 0;

export function FileAttach({ classId, items, setItems }: { classId: number; items: AttachItem[]; setItems: (f: (x: AttachItem[]) => AttachItem[]) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState<string | null>(null);
  const patch = (id: string, p: Partial<AttachItem>) => setItems((x) => x.map((it) => (it.id === id ? { ...it, ...p } : it)));

  async function add(list: FileList | null) {
    setErr(null);
    const files = Array.from(list ?? []);
    const room = MAX_FILES - items.length;
    if (files.length > room) setErr(`첨부파일은 ${MAX_FILES}개까지 올릴 수 있어요.`);
    for (const f of files.slice(0, Math.max(0, room))) {
      if (!fileAllowed(f.name)) {
        setErr(`PDF·한글·워드·엑셀·파워포인트·텍스트 파일만 올릴 수 있어요: ${f.name} (사진은 사진 칸에 넣어 주세요)`);
        continue;
      }
      if (f.size > MAX_FILE_BYTES) {
        setErr(`20MB가 넘는 파일이에요: ${f.name}`);
        continue;
      }
      const id = `f${++seq}`;
      setItems((x) => [...x, { id, name: f.name, size: f.size, progress: 0 }]);
      upload(`files/${safeFileName(f.name)}`, f, {
        access: "private",
        handleUploadUrl: "/api/files/upload",
        clientPayload: String(classId),
        contentType: f.type || mimeFor(f.name),
        onUploadProgress: (e) => patch(id, { progress: Math.round(e.percentage) }),
      })
        .then((b) => patch(id, { key: b.pathname, progress: 100 }))
        .catch((e: unknown) => patch(id, { error: e instanceof Error ? e.message : "올리지 못했어요" }));
    }
    if (ref.current) ref.current.value = "";
  }

  return (
    <div className={s.field}>
      <span className={s.label}>
        첨부파일 <span className={s.optional}>(문서 {MAX_FILES}개까지, 개당 20MB)</span>
      </span>
      {items.length > 0 && (
        <ul className={s.fileList}>
          {items.map((f) => (
            <li key={f.id} className={s.fileItem} data-error={!!f.error || undefined}>
              <span className={s.fileIcon} aria-hidden="true">{ICON[extOf(f.name)] ?? "📄"}</span>
              <span className={s.fileName}>
                <b>{f.name}</b>
                <small>{f.error ? f.error : f.key || f.existing ? prettySize(f.size) : `올리는 중 ${f.progress}%`}</small>
                {!f.key && !f.existing && !f.error && <span className={s.fileBar}><span style={{ width: `${f.progress}%` }} /></span>}
              </span>
              <button type="button" className={s.fileRemove} aria-label={`${f.name} 빼기`} onClick={() => setItems((x) => x.filter((y) => y.id !== f.id))}>
                <Icon name="close" size={14} stroke={2.6} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {items.length < MAX_FILES && (
        <button type="button" className={s.fileAdd} onClick={() => ref.current?.click()}>
          <Icon name="plus" size={18} /> 파일 첨부
        </button>
      )}
      <input ref={ref} type="file" accept={FILE_ACCEPT} multiple hidden onChange={(e) => add(e.target.files)} />
      {err && <p className={s.error}>{err}</p>}
    </div>
  );
}
