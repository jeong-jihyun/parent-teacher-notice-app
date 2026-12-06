"use client";

import { startTransition, useActionState, useEffect, useMemo, useRef, useState } from "react";
import { publishNotice, type PublishState } from "@/app/actions";
import { Icon } from "@/ui/Icon";
import ui from "@/ui/ui.module.css";
import s from "./compose.module.css";
import { RichEditor } from "./RichEditor";

const MAX_PHOTOS = 10;
const MAX_BYTES = 8 * 1024 * 1024;
const SEND_SIDE = 1280; // 서버 한도(4MB)에 10장이 들어가도록 보내기 전에 줄임. 서버에서 다시 EXIF 제거.

type Photo = { id: string; file: File; url: string };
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

export function ComposeForm({ className, classId, kind = "notice", kids }: { className: string; classId: number; kind?: "notice" | "announcement"; kids: { child: string; photoOk: boolean }[] }) {
  const [state, action, pending] = useActionState<PublishState, FormData>(publishNotice, null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [bodyHtml, setBodyHtml] = useState("");
  const [items, setItems] = useState("");
  const [important, setImportant] = useState(false);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => photos.forEach((p) => URL.revokeObjectURL(p.url)), [photos]);

  const blocked = useMemo(() => picked.filter((k) => !kids.find((x) => x.child === k)?.photoOk), [picked, kids]);
  const needKids = photos.length > 0 && picked.length === 0;
  const canPost = title.trim() && body.trim() && [...body].length <= 2000 && !blocked.length && !needKids && !pending;

  async function addFiles(list: FileList | File[] | null): Promise<Photo[]> {
    setPhotoError(null);
    const files = Array.from(list ?? []);
    const room = MAX_PHOTOS - photos.length;
    if (files.length > room) setPhotoError(`사진은 최대 ${MAX_PHOTOS}장까지 올릴 수 있어요.`);
    const next: Photo[] = [];
    for (const f of files.slice(0, room)) {
      if (!["image/jpeg", "image/png"].includes(f.type)) {
        setPhotoError(`JPEG·PNG 사진만 올릴 수 있어요: ${f.name}`);
        continue;
      }
      if (f.size > MAX_BYTES) {
        setPhotoError(`사진이 너무 커요(8MB 초과): ${f.name}`);
        continue;
      }
      try {
        const small = await shrink(f);
        next.push({ id: `p${++seq}`, file: small, url: URL.createObjectURL(small) });
      } catch {
        setPhotoError(`사진을 읽을 수 없어요: ${f.name}`);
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
    const order = new Map(photos.map((p, i) => [p.id, i]));
    fd.set(
      "bodyHtml",
      bodyHtml.replace(/<img[^>]*data-photo="([^"]+)"[^>]*>/g, (_m, id: string) => (order.has(id) ? `<img data-photo="${order.get(id)}">` : "")),
    );
    fd.set("items", items);
    if (important) fd.set("important", "1");
    photos.forEach((p) => fd.append("photos", p.file));
    if (photos.length) picked.forEach((k) => fd.append("kids", k));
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
            <div key={p.url} className={s.photo}>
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
        <input ref={fileRef} type="file" accept="image/jpeg,image/png" multiple hidden onChange={(e) => addFiles(e.target.files)} />
        {photoError && <p className={s.error}>{photoError}</p>}
      </div>

      {photos.length > 0 && (
        <div className={s.field}>
          <span className={s.label}>사진 속 아이</span>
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
                </button>
              );
            })}
          </div>
        </div>
      )}

      {photos.length > 0 && (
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
          <span className={s.toggle} data-on={!blocked.length && !needKids} aria-hidden="true" />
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
        {pending ? "게시 중…" : "게시하기"}
      </button>

      {confirming && (
        <div className={s.sheetBack} onClick={() => setConfirming(false)}>
          <div className={s.sheet} role="dialog" aria-modal="true" aria-labelledby="confirm-title" onClick={(e) => e.stopPropagation()}>
            <p id="confirm-title" className={s.sheetTitle}>
              {className} 보호자 {kids.length}명에게 게시할까요?
            </p>
            <p className={s.sheetText}>보호자마다 개인 링크가 만들어져요. 실제 문자·알림은 아직 보내지 않아요.</p>
            <div className={s.sheetBtns}>
              <button type="button" className={`${ui.btn} ${ui.btnSoft}`} onClick={() => setConfirming(false)}>
                취소
              </button>
              <button type="button" className={ui.btn} onClick={submit} autoFocus>
                게시하기
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
