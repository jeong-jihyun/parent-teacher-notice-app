import { notFound } from "next/navigation";
import { Suspense } from "react";
import { deliveryList } from "@/engine";
import { ReadsList, type ReadRow } from "@/features/ReadsList";
import { requireViewer, repoFor } from "@/server/viewer";
import { stamp } from "@/lib/format";
import { getRole } from "@/lib/role";
import { Icon, TopBar } from "@/ui";
import s from "../../../screens.module.css";

async function Reads({ params }: { params: PageProps<"/notices/[id]/reads">["params"] }) {
  const id = Number((await params).id);
  const role = await getRole();
  if (role !== "teacher") {
    return (
      <>
        <TopBar title="읽음 확인" back={`/notices/${id}`} />
        <p className={s.pad}>읽음 확인은 선생님과 관리자만 볼 수 있어요.</p>
      </>
    );
  }
  const v = await requireViewer();
  const repo = repoFor(v);
  const n = Number.isInteger(id) ? await repo.noticeById(id) : null;
  if (!n || !v.classes.some((c) => c.id === n.classId)) notFound();
  const list = await deliveryList(repo, id);
  const read = list.filter((d) => d.readAt).length;
  const pct = list.length ? Math.round((read / list.length) * 100) : 0;
  const rows: ReadRow[] = list.map((d) => ({
    id: d.deliveryId,
    child: d.child,
    guardian: d.guardian,
    readAt: d.readAt,
    when: d.readAt ? stamp(d.readAt) : "아직 확인 전",
    demoLink: null,
  }));

  return (
    <>
      <TopBar title="읽음 확인" back={`/notices/${id}`} />
      <div className={`${s.pad} ${s.stack} ${s.wrap}`}>
        <p className={s.muted}>{n.title}</p>
        <section className={s.readCard} aria-label="확인 현황">
          <div className={s.readCardTop}>
            <span className={s.bigCheck}>
              <Icon name="check" size={30} stroke={2.8} />
            </span>
            <div>
              <p className={s.readBig}>
                {list.length}명 중 {read}명 확인
              </p>
              <p className={s.muted}>확인율 {pct}%</p>
            </div>
          </div>
          <div className={s.bar} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="확인율">
            <span style={{ width: `${pct}%` }} />
          </div>
        </section>
        <ReadsList rows={rows} />
        <p className={s.muted}>보호자가 앱에서 알림장을 열고 &lsquo;확인했어요&rsquo;를 누르면 확인 완료로 바뀝니다. 아직 보호자가 연결되지 않은 아이는 미확인으로 남습니다.</p>
      </div>
    </>
  );
}

export default function ReadsPage({ params }: PageProps<"/notices/[id]/reads">) {
  return (
    <Suspense>
      <Reads params={params} />
    </Suspense>
  );
}
