"use client";

import { useSyncExternalStore } from "react";

function subscribe(cb: () => void) {
  window.addEventListener("resize", cb);
  return () => window.removeEventListener("resize", cb);
}

const snapshot = () => `${window.innerWidth}×${window.innerHeight}px · 배율 ${window.devicePixelRatio}`;

/** 개발 검수용: 기기가 인식한 화면 폭을 표시한다. 10단계에서 제거 예정. */
export function ViewportBadge() {
  const text = useSyncExternalStore(subscribe, snapshot, () => "");
  if (!text) return null;
  return <span>화면 크기 {text}</span>;
}
