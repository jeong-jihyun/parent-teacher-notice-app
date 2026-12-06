import { Suspense } from "react";
import { NoticeDetail } from "@/features/NoticeDetail";

async function Detail({ params }: { params: PageProps<"/notices/[id]">["params"] }) {
  const { id } = await params;
  return <NoticeDetail id={Number(id)} back="/notices" title="알림장 상세" />;
}

export default function NoticePage({ params }: PageProps<"/notices/[id]">) {
  return (
    <Suspense>
      <Detail params={params} />
    </Suspense>
  );
}
