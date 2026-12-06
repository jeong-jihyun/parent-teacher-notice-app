import { Suspense } from "react";
import { TopBar } from "@/ui";
import { CarePage } from "../care/CarePage";
import c from "../care/care.module.css";

export const metadata = { title: "투약의뢰서 · 다정한 알림장" };

async function Body({ searchParams }: { searchParams: PageProps<"/medication">["searchParams"] }) {
  return <CarePage kind="medication" sp={await searchParams} />;
}

export default function Page(props: PageProps<"/medication">) {
  return (
    <>
      <TopBar title="투약의뢰서" back="/" />
      <div className={c.page}>
        <Suspense fallback={<div style={{ minHeight: 300 }} />}>
          <Body searchParams={props.searchParams} />
        </Suspense>
      </div>
    </>
  );
}
