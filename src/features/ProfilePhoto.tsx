"use client";

/** 마이 탭: 프로필 사진 올리기(보내기 전에 800px로 줄임 → 서버에서 정사각 400px·위치정보 제거) */
import { startTransition, useActionState, useRef, useState } from "react";
import { removeMyPhoto, uploadMyPhoto, type PhotoState } from "@/app/actions";
import s from "@/app/(app)/screens.module.css";

async function shrink(file: File): Promise<File> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, 800 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("변환 실패"))), "image/jpeg", 0.9));
  return new File([blob], "profile.jpg", { type: "image/jpeg" });
}

export function ProfilePhoto({ has }: { has: boolean }) {
  const [state, action, pending] = useActionState<PhotoState, FormData>(uploadMyPhoto, null);
  const [err, setErr] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className={s.photoActions}>
      <button type="button" className={s.ctxBtn} disabled={pending} onClick={() => ref.current?.click()}>
        {pending ? "올리는 중…" : has ? "프로필 사진 바꾸기" : "프로필 사진 올리기"}
      </button>
      {has && !pending && (
        <form action={removeMyPhoto}>
          <button type="submit" className={s.linkBtn}>사진 지우기</button>
        </form>
      )}
      <input
        ref={ref}
        type="file"
        accept="image/jpeg,image/png"
        hidden
        onChange={async (e) => {
          setErr(null);
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          try {
            const fd = new FormData();
            fd.set("photo", await shrink(f));
            startTransition(() => action(fd));
          } catch {
            setErr("사진을 읽을 수 없어요.");
          }
        }}
      />
      {(err || state?.error) && <p role="alert" style={{ color: "var(--danger)", fontSize: 13 }}>{err ?? state?.error}</p>}
      {state?.ok && !pending && <p role="status" className={s.muted}>프로필 사진을 바꿨어요. 내 알림장에 이 사진이 보여요.</p>}
    </div>
  );
}
