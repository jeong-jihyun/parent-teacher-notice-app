import { NoticeBody } from "@/features/NoticeBody";
import { inlinePhotoKeys } from "@/lib/rich-text";
import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteNoticeAction, markRead } from "@/app/actions";
import s from "@/app/(app)/screens.module.css";
import { fullDate, longDate, stamp } from "@/lib/format";
import { getRole } from "@/lib/role";
import { noticeDetail } from "@/lib/views";
import { Icon, TopBar, ui } from "@/ui";
import { StaffAvatar } from "./Avatar";
import { NoticeFiles } from "./NoticeFiles";
import { ShareButton } from "./ShareButton";

export async function NoticeDetail({ id, back, title }: { id: number; back: string; title: string }) {
  const role = await getRole();
  const v = Number.isInteger(id) ? await noticeDetail(id, role) : null;
  if (!v) notFound();
  const { notice: n, photos } = v;
  const inline = inlinePhotoKeys(n.bodyHtml);
  const [first, ...rest] = photos.filter((ph) => !inline.has(ph.key)); // 본문에 넣은 사진은 본문에서만 보여 준다

  return (
    <article>
      <TopBar title={title} back={back} right={<ShareButton title={n.title} />} />
      <div className={`${s.pad} ${s.stack} ${s.wrap}`}>
        <div>
          {n.important && <span className={s.must}>필독</span>}
          <h2 className={s.detailTitle}>{n.title}</h2>
          <p className={s.date}>
            <Icon name="calendar" size={18} />
            {longDate(n.created)}
            {n.updated && <span className={s.muted}> · 수정됨 {stamp(n.updated)}</span>}
          </p>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {first && <img className={s.photoMain} src={first.url} alt={`${n.title} 사진 1`} />}
        {rest.length > 0 && (
          <div className={s.photoRow}>
            {rest.map((p, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={p.key} src={p.url} alt={`${n.title} 사진 ${i + 2}`} loading="lazy" />
            ))}
          </div>
        )}
        <NoticeBody body={n.body} bodyHtml={n.bodyHtml} />
        <NoticeFiles files={v.files} />
        {n.items && (
          <div className={s.items}>
            <span className={s.itemsCheck}>
              <Icon name="check" size={18} stroke={2.6} />
            </span>
            <div>
              <p style={{ fontWeight: 700 }}>준비물 안내</p>
              <p>{n.items}</p>
            </div>
          </div>
        )}
        {n.author && (
          <div className={s.author}>
            <StaffAvatar userId={v.authorRef.userId} photoKey={v.authorRef.photoKey} size={44} />
            <div>
              <p style={{ fontWeight: 700 }}>{n.author}</p>
              <p className={s.muted}>{fullDate(n.created)}</p>
            </div>
          </div>
        )}
        {v.canEdit && (
          <div className={s.editRow}>
            <Link href={`/notices/${n.id}/edit`} className={`${ui.btn} ${ui.btnSoft}`}>
              <Icon name="pencil" size={18} />
              고치기
            </Link>
            <details className={s.deleteBox}>
              <summary>지우기</summary>
              <form action={deleteNoticeAction}>
                <input type="hidden" name="noticeId" value={n.id} />
                <label className={s.muted}>
                  <input type="checkbox" name="sure" value="1" required /> 보호자 확인 기록과 사진까지 모두 지워지는 것을 확인했어요
                </label>
                <button type="submit" className={s.deleteBtn}>이 알림장 지우기</button>
              </form>
            </details>
          </div>
        )}
        {role === "teacher" && (
          <Link href={`/notices/${n.id}/reads`} className={s.readSummary}>
            <Icon name="users" />
            <span>
              <b>
                {v.total}명 중 {v.read}명
              </b>{" "}
              확인
            </span>
            <Icon name="chevron" size={18} />
          </Link>
        )}
      </div>
      {role === "parent" && (
        <div className={s.bottomAction}>
          <div className={s.wrap}>
            {v.myReadAt ? (
              <p className={s.readDone} role="status">
                <Icon name="check" size={20} stroke={2.6} />
                확인했어요 · {stamp(v.myReadAt)}
              </p>
            ) : (
              <form action={markRead}>
                <input type="hidden" name="noticeId" value={n.id} />
                <button type="submit" className={ui.btn}>
                  <Icon name="check" size={20} stroke={2.6} />
                  확인했어요
                </button>
              </form>
            )}
          </div>
        </div>
      )}
      {role === "teacher" && (
        <div className={s.bottomAction}>
          <div className={s.wrap}>
            <Link href={`/notices/${n.id}/reads`} className={ui.btn}>
              <Icon name="users" size={20} />
              읽음 확인 보기
            </Link>
          </div>
        </div>
      )}
    </article>
  );
}
