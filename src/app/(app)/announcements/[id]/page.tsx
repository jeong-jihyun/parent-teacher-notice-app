import { Suspense } from "react";
import { NoticeDetail } from "@/features/NoticeDetail";

async function Detail({ params }: { params: PageProps<"/announcements/[id]">["params"] }) {
  const { id } = await params;
  return <NoticeDetail id={Number(id)} back="/announcements" title="공지 상세" />;
}

export default function AnnouncementPage({ params }: PageProps<"/announcements/[id]">) {
  return (
    <Suspense>
      <Detail params={params} />
    </Suspense>
  );
}
