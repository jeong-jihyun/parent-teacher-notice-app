"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/ui/Icon";

/** 알림장 쓰기 버튼(선생님). 작성 화면과 읽음 확인 화면에서는 숨긴다. */
export function WriteFab({ className, kind = "notice" }: { className: string; kind?: "notice" | "announcement" }) {
  const path = usePathname();
  if (path.endsWith("/new") || path.endsWith("/reads")) return null;
  return (
    <Link href={kind === "announcement" ? "/notices/new?kind=announcement" : "/notices/new"} className={className}>
      <Icon name="plus" size={20} />
      {kind === "announcement" ? "공지 쓰기" : "알림장 쓰기"}
    </Link>
  );
}
