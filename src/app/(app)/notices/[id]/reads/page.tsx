import { notFound } from "next/navigation";
import { Suspense } from "react";
import { deliveryList } from "@/engine";
import { ReadsList, type ReadRow } from "@/features/ReadsList";
import { demo } from "@/lib/demo";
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
        <p className={s.pad}>읽음 확인은 선생님만 볼 수 있어요. 마이 탭에서 &lsquo;선생님으로 보기&rsquo;로 바꿔 보세요.</p>
      </>
    );
  }
  const { repo } = await demo();
  const n = Number.isInteger(id) ? await repo.noticeById(id) : null;
  if (!n) notFound();
  const list = await deliveryList(repo, id);
  const tokens = new Map((await repo.deliveriesForNotice(id)).map((d) => [d.id, d.token]));
  const read = list.filter((d) => d.readAt).length;
  const pct = Math.round((read / list.length) * 100);
  const rows: ReadRow[] = list.map((d) => ({
    id: d.deliveryId,
    child: d.child,
    guardian: d.guardian,
    readAt: d.readAt,
    when: d.readAt ? stamp(d.readAt) : "아직 확인 전",
    demoLink: d.readAt ? null : `/n/${tokens.get(d.deliveryId)}`,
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
        <p className={s.muted}>
          <Icon name="link" size={14} /> 표시는 데모용입니다. 미확인 보호자의 개인 링크를 열어 보면 그 보호자가 &lsquo;확인 완료&rsquo;로 바뀝니다. 실제 문자·알림은 보내지 않습니다.
        </p>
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
