"use client";

import { usePathname } from "next/navigation";
import { relTime } from "@/lib/format";
import type { ListItem } from "@/lib/views";
import { Empty, NoticeCard } from "@/ui";

/** 알림장·공지 목록. 넓은 화면에서는 왼쪽 칸에 고정되고, 지금 보고 있는 항목을 표시한다. */
export function NoticeList({ items, base, role, aside, empty = "아직 알림장이 없어요" }: { items: ListItem[]; base: string; role: "parent" | "teacher"; aside?: boolean; empty?: string }) {
  const path = usePathname();
  if (!items.length) return <Empty title={empty}>{role === "teacher" ? "아래 쓰기 버튼으로 첫 글을 올려 보세요." : "새로운 소식이 오면 알려드릴게요!"}</Empty>;
  return (
    <>
      {items.map((n, i) => {
        const href = `${base}/${n.id}`;
        return (
          <NoticeCard
            key={n.id}
            href={href}
            title={n.title}
            time={relTime(n.created)}
            kind={n.kind}
            photo={n.photo}
            preview={n.preview}
            important={n.important}
            unread={role === "parent" && n.unread}
            meta={role === "teacher" ? `${n.total}명 중 ${n.read}명 확인` : undefined}
            active={path === href || path.startsWith(`${href}/`) || (!!aside && i === 0 && path === base)}
          />
        );
      })}
    </>
  );
}
