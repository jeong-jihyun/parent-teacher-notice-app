"use client";

/**
 * 사진 고르기 입력칸(모든 화면 공용). 휴대폰에서 갤러리(앨범)가 뜨도록 accept="image/*"로 고정하고,
 * 버튼에서 ref.current.click()으로 연다. 새 화면에서 사진을 고를 때는 반드시 이것을 쓴다.
 */
import type { Ref } from "react";

export function PhotoFileInput({ ref, multiple, onFiles }: { ref: Ref<HTMLInputElement>; multiple?: boolean; onFiles: (files: File[]) => void }) {
  return (
    <input
      ref={ref}
      type="file"
      accept="image/*"
      multiple={multiple}
      hidden
      onChange={(e) => {
        const files = Array.from(e.target.files ?? []);
        e.target.value = "";
        if (files.length) onFiles(files);
      }}
    />
  );
}
