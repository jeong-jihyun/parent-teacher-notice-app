import { Suspense } from "react";
import { TopBar } from "@/ui";
import { CarePage } from "../care/CarePage";
import c from "../care/care.module.css";

export const metadata = { title: "귀가동의서 · 다정한 알림장" };

async function Body({ searchParams }: { searchParams: PageProps<"/pickup">["searchParams"] }) {
  return <CarePage kind="pickup" sp={await searchParams} />;
}

export default function Page(props: PageProps<"/pickup">) {
  return (
    <>
      <TopBar title="귀가동의서" back="/" />
      <div className={c.page}>
        <Suspense fallback={<div style={{ minHeight: 300 }} />}>
          <Body searchParams={props.searchParams} />
        </Suspense>
      </div>
    </>
  );
}
