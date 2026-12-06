"use client";

import { startTransition, useActionState, useEffect, useMemo, useRef, useState } from "react";
import { editNoticeAction, publishNotice, type PublishState } from "@/app/actions";
import { Icon } from "@/ui/Icon";
import ui from "@/ui/ui.module.css";
import s from "./compose.module.css";
import { RichEditor } from "./RichEditor";
import { FileAttach, type AttachItem } from "./FileAttach";

const MAX_PHOTOS = 10;
const MAX_BYTES = 8 * 1024 * 1024;
const SEND_SIDE = 1280; // 서버 한도(4MB)에 10장이 들어가도록 보내기 전에 줄임. 서버에서 다시 EXIF 제거.

/** 새 사진(file 있음) 또는 수정할 때 남겨 둔 기존 사진(key 있음) */
type Photo = { id: string; url: string; file?: File; key?: string };
export type EditInit = {
  noticeId: number;
  title: string;
  html: string;
  items: string | null;
  important: boolean;
  photos: { key: string; url: string }[];
  files: { key: string; name: string; size: number }[];
};
let seq = 0;

async function shrink(file: File): Promise<File> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, SEND_SIDE / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, w, h);
  const type = file.type === "image/png" ? "image/png" : "image/jpeg";
  const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("변환 실패"))), type, 0.85));
  return new File([blob], file.name.replace(/\.[^.]+$/, type === "image/png" ? ".png" : ".jpg"), { type });
}

export function ComposeForm({
  className,
  classId,
  kind = "notice",
  kids,
  edit,
}: {
  className: string;
  classId: number;
  kind?: "notice" | "announcement";
  kids: { child: string; photoOk: boolean }[];
  edit?: EditInit;
}) {
  const [state, action, pending] = useActionState<PublishState, FormData>(edit ? editNoticeAction : publishNotice, null);
  const [title, setTitle] = useState(edit?.title ?? "");
  const [body, setBody] = useState(edit ? "-" : "");
  const [bodyHtml, setBodyHtml] = useState(edit?.html ?? "");
  const [items, setItems] = useState(edit?.items ?? "");
  const [important, setImportant] = useState(edit?.important ?? false);
  const [photos, setPhotos] = useState<Photo[]>(() => (edit?.photos ?? []).map((p) => ({ id: `k:${p.key}`, key: p.key, url: p.url })));
  const [picked, setPicked] = useState<string[]>([]);
  const [attach, setAttach] = useState<AttachItem[]>(() => (edit?.files ?? []).map((f) => ({ id: `k:${f.key}`, key: f.key, name: f.name, size: f.size, existing: true, progress: 100 })));
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const multiRef = useRef<HTMLInputElement>(null);

  // 화면을 떠날 때만 임시 주소를 정리한다(사진을 더 넣을 때 앞 사진이 사라지지 않게)
  const urlsRef = useRef<string[]>([]);
  useEffect(() => () => urlsRef.current.forEach((u) => URL.revokeObjectURL(u)), []);
  const newPhotos = photos.filter((p) => p.file);

  const blocked = useMemo(() => picked.filter((k) => !kids.find((x) => x.child === k)?.photoOk), [picked, kids]);
  const needKids = newPhotos.length > 0 && picked.length === 0;
  // 게시하기가 꺼져 있을 때 이유를 바로 알려 준다
  const reasons = [
    !kids.length && "이 반에 원아가 없어요. 관리 화면에서 원아 명단을 먼저 넣어 주세요.",
    !title.trim() && "제목을 적어 주세요.",
    !body.trim() && "내용을 적어 주세요.",
    [...body].length > 2000 && "내용이 2,000자를 넘었어요.",
    needKids && "사진에 나온 아이를 골라 주세요(사진 속 아이 칸).",
    blocked.length > 0 && `사진 공개에 동의하지 않은 아이가 있어요: ${blocked.join(", ")}`,
    attach.some((f) => !f.key && !f.error) && "첨부파일을 올리는 중이에요. 잠시만 기다려 주세요.",
    attach.some((f) => f.error) && "올리지 못한 첨부파일이 있어요. 빼고 다시 넣어 주세요.",
  ].filter(Boolean) as string[];
  const canPost = !reasons.length && !pending;

  async function addFiles(list: FileList | File[] | null): Promise<Photo[]> {
    setPhotoError(null);
    const files = Array.from(list ?? []);
    const room = MAX_PHOTOS - photos.length;
    if (files.length > room) setPhotoError(`사진은 최대 ${MAX_PHOTOS}장까지 올릴 수 있어요.`);
    const next: Photo[] = [];
    for (const f of files.slice(0, room)) {
      // 앨범·카메라 어느 형식이든 받아서 보내기 전에 JPEG(PNG는 PNG)로 바꾼다
      if (f.type && !f.type.startsWith("image/")) {
        setPhotoError(`사진만 넣을 수 있어요: ${f.name}`);
        continue;
      }
      if (f.size > MAX_BYTES) {
        setPhotoError(`사진이 너무 커요(8MB 초과): ${f.name}`);
        continue;
      }
      try {
        const small = await shrink(f);
        const url = URL.createObjectURL(small);
        urlsRef.current.push(url);
        next.push({ id: `p${++seq}`, file: small, url });
      } catch {
        setPhotoError(`이 사진 형식은 읽을 수 없어요: ${f.name} (JPEG·PNG로 바꿔 주세요)`);
      }
    }
    setPhotos((p) => [...p, ...next]);
    if (fileRef.current) fileRef.current.value = "";
    return next;
  }

  function submit() {
    const fd = new FormData();
    fd.set("classId", String(classId));
    fd.set("kind", kind);
    fd.set("title", title);
    fd.set("body", body);
    // 본문 속 사진: 화면용 임시 번호 → 보내는 사진 순서 번호. 빠진 사진은 본문에서도 뺀다.
    const order = new Map(newPhotos.map((p, i) => [p.id, i]));
    const kept = new Set(photos.filter((p) => p.key).map((p) => p.id));
    fd.set(
      "bodyHtml",
      bodyHtml.replace(/<img[^>]*data-photo="([^"]+)"[^>]*>/g, (_m, id: string) =>
        order.has(id) ? `<img data-photo="${order.get(id)}">` : kept.has(id) ? `<img data-photo-key="${id.slice(2)}">` : "",
      ),
    );
    fd.set("files", JSON.stringify(attach.filter((f) => f.key && !f.existing).map((f) => ({ key: f.key, name: f.name }))));
    attach.filter((f) => f.existing).forEach((f) => fd.append("keepFile", f.key!));
    if (edit) {
      fd.set("noticeId", String(edit.noticeId));
      photos.filter((p) => p.key).forEach((p) => fd.append("keep", p.key!));
    }
    fd.set("items", items);
    if (important) fd.set("important", "1");
    newPhotos.forEach((p) => fd.append("photos", p.file!));
    if (newPhotos.length) picked.forEach((k) => fd.append("kids", k));
    setConfirming(false);
    startTransition(() => action(fd));
  }

  return (
    <form
      className={s.form}
      onSubmit={(e) => {
        e.preventDefault();
        if (canPost) setConfirming(true);
      }}
    >
      <div className={s.field}>
        <span className={s.label}>전달 대상</span>
        <div className={s.target}>
          <Icon name="users" />
          <span>
            {className} 전체 <span className={s.count}>· 아이 {kids.length}명</span>
          </span>
        </div>
      </div>

      <label className={s.field}>
        <span className={s.label}>제목</span>
        <input className={s.input} value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} placeholder="오늘의 활동을 전해요" required />
        <span className={s.counter}>{[...title].length}/60</span>
      </label>

      <div className={s.field}>
        <span className={s.label}>내용</span>
        <RichEditor
          initialHtml={edit?.html}
          onImages={async (files) => (await addFiles(files)).map((p) => ({ id: p.id, url: p.url }))}
          placeholder="오늘은 날씨가 좋아 바깥놀이를 진행했습니다."
          maxChars={2000}
          length={[...body].length}
          onChange={(html, text) => {
            setBodyHtml(html);
            setBody(text);
          }}
        />
        <span className={s.counter} style={[...body].length > 2000 ? { color: "var(--danger)" } : undefined}>{[...body].length}/2,000</span>
      </div>

      <label className={s.field}>
        <span className={s.label}>
          준비물 안내 <span className={s.optional}>(선택)</span>
        </span>
        <input className={s.input} value={items} maxLength={200} onChange={(e) => setItems(e.target.value)} placeholder="물통 · 모자 · 편한 운동화" />
      </label>

      <label className={s.check}>
        <input type="checkbox" checked={important} onChange={(e) => setImportant(e.target.checked)} />
        <span className={s.must}>필독</span>
        꼭 읽어야 하는 알림장으로 표시
      </label>

      <div className={s.field}>
        <span className={s.label}>
          사진 <span className={s.optional}>(본문에 넣은 사진 포함 최대 {MAX_PHOTOS}장)</span>
        </span>
        <div className={s.photos}>
          {photos.map((p, i) => (
            <div key={p.id} className={s.photo}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt={`첨부 사진 ${i + 1}`} />
              <button type="button" className={s.remove} aria-label={`사진 ${i + 1} 빼기`} onClick={() => setPhotos((x) => x.filter((y) => y !== p))}>
                <Icon name="close" size={14} stroke={2.6} />
              </button>
            </div>
          ))}
          {photos.length < MAX_PHOTOS && (
            <button type="button" className={s.add} onClick={() => fileRef.current?.click()}>
              <Icon name="camera" size={26} />
              추가
            </button>
          )}
        </div>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => addFiles(e.target.files)} />
        <input ref={multiRef} type="file" accept="image/*" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
        {photos.length < MAX_PHOTOS && (
          <button type="button" className={s.multiLink} onClick={() => multiRef.current?.click()}>여러 장 한 번에 고르기(파일에서)</button>
        )}
        {photoError && <p className={s.error}>{photoError}</p>}
      </div>

      <FileAttach classId={classId} items={attach} setItems={setAttach} />

      {newPhotos.length > 0 && (
        <div className={s.field}>
          <span className={s.label}>{edit ? "새로 넣은 사진 속 아이" : "사진 속 아이"}</span>
          <p className={s.hint}>사진에 나온 아이를 모두 눌러 주세요. 동의하지 않은 아이는 회색으로 보여요.</p>
          {!kids.length && <p className={s.error}>이 반에 등록된 원아가 없어요. 관리 화면에서 원아 명단을 먼저 넣어 주세요.</p>}
          <div className={s.chips} role="group" aria-label="사진에 나온 아이 선택">
            {kids.map((k) => {
              const on = picked.includes(k.child);
              return (
                <button
                  key={k.child}
                  type="button"
                  className={s.chip}
                  aria-pressed={on}
                  data-blocked={!k.photoOk || undefined}
                  onClick={() => setPicked((x) => (on ? x.filter((y) => y !== k.child) : [...x, k.child]))}
                >
                  {on && <Icon name="check" size={14} stroke={2.8} />}
                  {k.child}
                  {!k.photoOk && <span className={s.noConsent}>미동의</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {newPhotos.length > 0 && (
        <div className={`${s.consent} ${blocked.length ? s.consentBad : needKids ? s.consentWait : s.consentOk}`} role="status">
          <Icon name={blocked.length ? "alert" : "shield"} />
          <div>
            <p className={s.consentTitle}>사진 공개 동의 확인</p>
            <p className={s.consentText}>
              {blocked.length
                ? `사진 공개 동의가 없는 아이가 있어요: ${blocked.join(", ")}. 이 아이가 나오지 않은 사진으로 바꾸거나 선택을 빼 주세요.`
                : needKids
                  ? "사진에 나온 아이를 골라 주세요. 동의 여부를 바로 확인해요."
                  : `선택한 아이 ${picked.length}명 모두 사진 공개에 동의했어요.`}
            </p>
          </div>
          <span className={s.statusPill} data-ok={!blocked.length && !needKids}>{blocked.length ? "게시 불가" : needKids ? "아이 선택 필요" : "확인 완료"}</span>
        </div>
      )}

      {state?.error && (
        <p className={s.serverError} role="alert">
          <Icon name="alert" size={18} />
          {state.error}
        </p>
      )}

      <button type="submit" className={ui.btn} disabled={!canPost}>
        <Icon name="send" size={20} />
        {pending ? (edit ? "저장 중…" : "게시 중…") : edit ? "고친 내용 저장" : "게시하기"}
      </button>
      {!pending && reasons.length > 0 && (
        <ul className={s.reasons} aria-live="polite">
          {reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      )}

      {confirming && (
        <div className={s.sheetBack} onClick={() => setConfirming(false)}>
          <div className={s.sheet} role="dialog" aria-modal="true" aria-labelledby="confirm-title" onClick={(e) => e.stopPropagation()}>
            <p id="confirm-title" className={s.sheetTitle}>
              {edit ? "고친 내용으로 바꿀까요?" : `${className} 보호자 ${kids.length}명에게 게시할까요?`}
            </p>
            <p className={s.sheetText}>{edit ? "이미 확인한 보호자의 확인 기록은 그대로 남고, '수정됨'으로 표시돼요." : "보호자마다 개인 링크가 만들어져요. 실제 문자·알림은 아직 보내지 않아요."}</p>
            <div className={s.sheetBtns}>
              <button type="button" className={`${ui.btn} ${ui.btnSoft}`} onClick={() => setConfirming(false)}>
                취소
              </button>
              <button type="button" className={ui.btn} onClick={submit} autoFocus>
                {edit ? "저장" : "게시하기"}
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
