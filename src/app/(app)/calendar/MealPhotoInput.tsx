"use client";

/** 급식 사진 고르기: 앨범이 뜨도록 모든 사진을 받고, 보내기 전에 1280px JPEG로 줄인다 */
import { useRef } from "react";
import c from "./calendar.module.css";

export function MealPhotoInput() {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <input
      ref={ref}
      type="file"
      name="photo"
      accept="image/*"
      className={c.input}
      required
      onChange={async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        try {
          const bmp = await createImageBitmap(f, { imageOrientation: "from-image" });
          const k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
          const cv = document.createElement("canvas");
          cv.width = Math.round(bmp.width * k);
          cv.height = Math.round(bmp.height * k);
          cv.getContext("2d")!.drawImage(bmp, 0, 0, cv.width, cv.height);
          const blob = await new Promise<Blob | null>((r) => cv.toBlob(r, "image/jpeg", 0.85));
          if (!blob || !ref.current) return;
          const dt = new DataTransfer();
          dt.items.add(new File([blob], "meal.jpg", { type: "image/jpeg" }));
          ref.current.files = dt.files;
        } catch {
          /* 바꾸지 못하면 원본을 보낸다(서버에서 JPEG·PNG만 받음) */
        }
      }}
    />
  );
}
