"use client";

/** 앨범 올리기: 사진(교직원) · 동영상(선생님만, 지급된 기관만) · 유튜브 링크 */
import { startTransition, useActionState, useRef, useState } from "react";
import { stripMoov, topLevelBoxes } from "@/lib/mp4meta";
import { addPhotosAction, addYoutubeAction, finishVideoAction, startVideoAction, type FormState } from "./actions";
import { PhotoFileInput } from "@/features/PhotoFileInput";
import { NeedDialog } from "@/features/NeedDialog";
import a from "./album.module.css";

type Kid = { child: string; photoOk: boolean };
const MB = 1024 * 1024;

function KidPicker({ kids, picked, setPicked }: { kids: Kid[]; picked: string[]; setPicked: (f: (x: string[]) => string[]) => void }) {
  const blocked = picked.filter((k) => !kids.find((x) => x.child === k)?.photoOk);
  return (
    <>
      <span className={a.muted}>나온 아이를 모두 골라 주세요(동의하지 않은 아이는 점선)</span>
      <div className={a.kids}>
        {kids.map((k) => {
          const on = picked.includes(k.child);
          return (
            <button key={k.child} type="button" className={a.kid} aria-pressed={on} data-no={!k.photoOk || undefined} onClick={() => setPicked((x) => (on ? x.filter((y) => y !== k.child) : [...x, k.child]))}>
              {k.child}{!k.photoOk ? " · 미동의" : ""}
            </button>
          );
        })}
      </div>
      {blocked.length > 0 && <p className={a.err}>사진 공개에 동의하지 않은 아이가 있어요: {blocked.join(", ")}</p>}
    </>
  );
}

async function shrink(file: File): Promise<File> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("x"))), "image/jpeg", 0.85));
  return new File([blob], "album.jpg", { type: "image/jpeg" });
}

function videoSeconds(file: File) {
  return new Promise<number>((res, rej) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => {
      URL.revokeObjectURL(v.src);
      res(v.duration);
    };
    v.onerror = () => rej(new Error("영상을 읽을 수 없어요"));
    v.src = URL.createObjectURL(file);
  });
}

/** 촬영 위치 정보 지우기: moov 상자만 읽어 udta·meta를 free로 바꾼 새 파일을 만든다 */
async function stripVideo(file: File): Promise<File> {
  const tops = await topLevelBoxes(file.size, async (x, y) => new Uint8Array(await file.slice(x, y).arrayBuffer()));
  const moov = tops.find((b) => b.type === "moov");
  if (!moov) throw new Error("MP4·MOV 동영상만 올릴 수 있어요");
  if (moov.size > 32 * MB) throw new Error("동영상 정보가 너무 커서 올릴 수 없어요");
  const buf = new Uint8Array(await file.slice(moov.start, moov.start + moov.size).arrayBuffer());
  stripMoov(buf);
  return new File([file.slice(0, moov.start), buf, file.slice(moov.start + moov.size)], file.name, { type: file.type });
}

export function AlbumUpload({
  classes, kidsByClass, canVideo, quota,
}: {
  classes: { id: number; name: string }[];
  kidsByClass: Record<number, Kid[]>;
  canVideo: boolean;
  quota: { granted: number; used: number; left: number } | null;
}) {
  const [mode, setMode] = useState<"photo" | "video" | "youtube">("photo");
  const photoRef = useRef<HTMLInputElement>(null);
  const [classId, setClassId] = useState(classes[0]?.id ?? 0);
  const [picked, setPicked] = useState<string[]>([]);
  const [caption, setCaption] = useState("");
  const [photos, setPhotos] = useState<File[]>([]);
  const [video, setVideo] = useState<{ file: File; seconds: number } | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [msg, setMsg] = useState<FormState>(null);
  const [need, setNeed] = useState<string[] | null>(null);
  const [pState, photoAction, pPending] = useActionState<FormState, FormData>(addPhotosAction, null);
  const [yState, ytAction, yPending] = useActionState<FormState, FormData>(addYoutubeAction, null);
  const kids = kidsByClass[classId] ?? [];
  const blocked = picked.some((k) => !kids.find((x) => x.child === k)?.photoOk);

  async function uploadVideo() {
    if (!video) return;
    setMsg(null);
    try {
      setProgress(0);
      const clean = await stripVideo(video.file);
      const type = clean.type === "video/quicktime" ? "video/quicktime" : "video/mp4";
      const st = await startVideoAction({ classId, bytes: clean.size, seconds: video.seconds, contentType: type, kids: picked, caption });
      if (st.error || !st.url || !st.id) throw new Error(st.error ?? "올리지 못했어요");
      await new Promise<void>((res, rej) => {
        const x = new XMLHttpRequest();
        x.open("PUT", st.url!);
        x.setRequestHeader("Content-Type", type);
        x.upload.onprogress = (e) => e.lengthComputable && setProgress(Math.round((e.loaded / e.total) * 100));
        x.onload = () => (x.status < 300 ? res() : rej(new Error(`저장소가 받지 않았어요(${x.status})`)));
        x.onerror = () => rej(new Error("올리는 중 연결이 끊겼어요"));
        x.send(clean);
      });
      const fin = await finishVideoAction(st.id);
      if (fin.error) throw new Error(fin.error);
      setMsg({ ok: "동영상을 앨범에 올렸어요" });
      setVideo(null);
      setPicked([]);
      setCaption("");
    } catch (e) {
      setMsg({ error: e instanceof Error ? e.message : "올리지 못했어요" });
    } finally {
      setProgress(null);
    }
  }

  return (
    <section className={a.card} aria-label="앨범에 올리기">
      <NeedDialog items={need} onClose={() => setNeed(null)} title="아직 올릴 수 없어요" />
      <div className={a.tabs}>
        <button type="button" className={a.tab} aria-pressed={mode === "photo"} onClick={() => setMode("photo")}>📷 사진</button>
        {canVideo && <button type="button" className={a.tab} aria-pressed={mode === "video"} onClick={() => setMode("video")}>🎬 동영상</button>}
        <button type="button" className={a.tab} aria-pressed={mode === "youtube"} onClick={() => setMode("youtube")}>▶ 유튜브</button>
      </div>
      {classes.length > 1 && (
        <select className={a.select} value={classId} onChange={(e) => { setClassId(Number(e.target.value)); setPicked([]); }} aria-label="반">
          {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      )}

      {mode === "photo" && (
        <form
          className={a.card}
          style={{ boxShadow: "none", padding: 0 }}
          onSubmit={(e) => {
            e.preventDefault();
            const r = [!photos.length && "올릴 사진을 골라 주세요.", !picked.length && "사진에 나온 아이를 골라 주세요.", blocked && "사진 공개에 동의하지 않은 아이는 올릴 수 없어요. 기관 관리에서 동의를 확인해 주세요."].filter(Boolean) as string[];
            if (r.length) return setNeed(r);
            const fd = new FormData();
            fd.set("classId", String(classId));
            fd.set("caption", caption);
            photos.forEach((p) => fd.append("photos", p));
            picked.forEach((k) => fd.append("kids", k));
            startTransition(() => photoAction(fd));
            setPhotos([]);
          }}
        >
          <button type="button" className={`${a.btn} ${a.ghost}`} onClick={() => photoRef.current?.click()} disabled={photos.length >= 10}>
            📷 사진 추가 (최대 10장)
          </button>
          <PhotoFileInput ref={photoRef} multiple onFiles={async (fs) => {
            const add = await Promise.all(fs.map((f) => shrink(f).catch(() => f)));
            setPhotos((x) => [...x, ...add].slice(0, 10));
          }} />
          {photos.length > 0 && <p className={a.muted}>{photos.length}장 골랐어요(최대 10장) · <button type="button" className={a.multiLink} style={{ display: "inline" }} onClick={() => setPhotos([])}>다시 고르기</button></p>}
          <KidPicker kids={kids} picked={picked} setPicked={setPicked} />
          <input className={a.input} value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={200} placeholder="설명 (선택)" />
          {pState?.error && <p className={a.err}>{pState.error}</p>}
          {pState?.ok && <p className={a.ok}>{pState.ok}</p>}
          <button className={a.btn} disabled={pPending}>{pPending ? "올리는 중…" : "앨범에 올리기"}</button>
        </form>
      )}

      {mode === "video" && canVideo && (
        <div className={a.card} style={{ boxShadow: "none", padding: 0 }}>
          {quota && (
            <div className={a.quota}>
              <b>이번 달 동영상 용량</b>
              <span className={a.muted}>지급 {(quota.granted / 1024 ** 3).toFixed(1)}GB − 이번 달 올린 양 {(quota.used / MB).toFixed(0)}MB = 남은 양 <b>{(quota.left / MB).toFixed(0)}MB</b></span>
              <span className={a.track}><i style={{ width: `${Math.min(100, (quota.used / quota.granted) * 100)}%` }} /></span>
              <span className={a.muted}>매달 1일에 다시 채워져요. 지워도 이번 달 올린 양은 줄지 않아요.</span>
            </div>
          )}
          <label className={`${a.btn} ${a.ghost}`} style={{ display: "grid", placeItems: "center" }}>
            동영상 고르기 (3분·300MB까지)
            <input type="file" accept="video/*" hidden onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              setMsg(null);
              if (!f) return;
              if (!["video/mp4", "video/quicktime"].includes(f.type)) return setMsg({ error: "MP4·MOV 동영상만 올릴 수 있어요" });
              if (f.size > 300 * MB) return setMsg({ error: "300MB가 넘는 영상이에요" });
              try {
                const sec = await videoSeconds(f);
                if (sec > 181) return setMsg({ error: "3분이 넘는 영상이에요" });
                setVideo({ file: f, seconds: sec });
              } catch {
                setMsg({ error: "영상을 읽을 수 없어요" });
              }
            }} />
          </label>
          {video && <p className={a.muted}>{video.file.name} · {(video.file.size / MB).toFixed(1)}MB · {Math.round(video.seconds)}초</p>}
          <KidPicker kids={kids} picked={picked} setPicked={setPicked} />
          <input className={a.input} value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={200} placeholder="설명 (선택)" />
          {progress !== null && <span className={a.progress}><i style={{ width: `${progress}%` }} /></span>}
          {msg?.error && <p className={a.err}>{msg.error}</p>}
          {msg?.ok && <p className={a.ok}>{msg.ok}</p>}
          <button type="button" className={a.btn} disabled={progress !== null} onClick={() => {
            const r = [!video && "올릴 동영상을 골라 주세요.", !picked.length && "영상에 나온 아이를 골라 주세요.", blocked && "사진 공개에 동의하지 않은 아이는 올릴 수 없어요. 기관 관리에서 동의를 확인해 주세요."].filter(Boolean) as string[];
            if (r.length) setNeed(r);
            else uploadVideo();
          }}>
            {progress !== null ? `올리는 중 ${progress}%` : "동영상 올리기"}
          </button>
          <p className={a.muted}>올리기 전에 촬영 위치 정보를 지우고, 올린 뒤 서버에서 한 번 더 확인해요.</p>
        </div>
      )}

      {mode === "youtube" && (
        <form className={a.card} style={{ boxShadow: "none", padding: 0 }} action={ytAction}>
          <input type="hidden" name="classId" value={classId} />
          <input className={a.input} name="url" inputMode="url" placeholder="유튜브 주소 (https://youtu.be/…)" required />
          <input className={a.input} name="caption" maxLength={200} placeholder="설명 (선택)" />
          {yState?.error && <p className={a.err}>{yState.error}</p>}
          {yState?.ok && <p className={a.ok}>{yState.ok}</p>}
          <button className={a.btn} disabled={yPending}>{yPending ? "넣는 중…" : "앨범에 넣기"}</button>
          <p className={a.muted}>기관 유튜브 채널에 올린 영상을 링크로 넣어요(저장 용량을 쓰지 않아요). 일부 공개 영상은 링크가 퍼지면 누구나 볼 수 있어요.</p>
        </form>
      )}
    </section>
  );
}
