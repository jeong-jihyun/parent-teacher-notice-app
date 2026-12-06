import { Suspense } from "react";
import { ComposeForm } from "@/features/ComposeForm";
import { demo, DEMO_CLASS } from "@/lib/demo";
import { getRole } from "@/lib/role";
import { TopBar } from "@/ui";
import s from "../../screens.module.css";

async function Compose() {
  if ((await getRole()) !== "teacher") {
    return <p className={s.pad}>알림장은 선생님만 쓸 수 있어요. 마이 탭에서 &lsquo;선생님으로 보기&rsquo;로 바꿔 보세요.</p>;
  }
  const { repo, cls } = await demo();
  const kids = (await repo.activeGuardians(cls.id))
    .map((g) => ({ child: g.child, photoOk: g.photoOk }))
    .sort((a, b) => a.child.localeCompare(b.child, "ko"));
  return (
    <div className={`${s.pad} ${s.wrap}`}>
      <ComposeForm className={DEMO_CLASS} kids={kids} />
    </div>
  );
}

export default function NewNoticePage() {
  return (
    <>
      <TopBar title="알림장 작성" back="/notices" />
      <Suspense>
        <Compose />
      </Suspense>
    </>
  );
}
