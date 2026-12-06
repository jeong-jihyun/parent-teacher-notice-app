import { NoticeBody } from "@/features/NoticeBody";
import { inlinePhotoKeys } from "@/lib/rich-text";
import type { Metadata } from "next";
import { Suspense } from "react";
import s from "@/app/(app)/screens.module.css";
import { NoticeError, openByToken } from "@/engine";
import { StaffAvatar } from "@/features/Avatar";
import { noticeAuthor } from "@/server/avatar";
import { noticeFiles } from "@/server/notice-files";
import { NoticeFiles } from "@/features/NoticeFiles";
import { getDb } from "@/db";
import { DrizzleRepo, orgIdForToken } from "@/server/drizzle-repo";
import { connection } from "next/server";
import { fullDate, longDate, stamp } from "@/lib/format";
import { photoUrl } from "@/lib/views";
import { Icon, Logo } from "@/ui";

export const metadata: Metadata = { title: "다정한 알림장", robots: { index: false, follow: false }, referrer: "no-referrer" };

/** 보호자 개인 링크: 열면 그 보호자에게 온 알림장만 보여 주고, 처음 연 시각을 '확인'으로 남긴다. */
async function Opened({ params }: { params: PageProps<"/n/[token]">["params"] }) {
  const { token } = await params;
  await connection();
  const db = getDb();
  const orgId = /^[A-Za-z0-9_-]{16}$/.test(token) ? await orgIdForToken(db, token) : null;
  if (!orgId) return <InvalidLink />;
  const repo = new DrizzleRepo(db, orgId);
  let n: Awaited<ReturnType<typeof openByToken>> | null = null;
  try {
    n = await openByToken(repo, token);
  } catch (e) {
    if (!(e instanceof NoticeError)) throw e;
  }
  if (!n) return <InvalidLink />;
  const inline = inlinePhotoKeys(n.bodyHtml);
  const author = await noticeAuthor(db, n.noticeId);
  const files = await noticeFiles(db, n.noticeId);
  const [first, ...rest] = n.photos.filter((ph) => !inline.has(ph.key));
  return (
    <div className={`${s.pad} ${s.stack} ${s.wrap}`}>
      <div>
        <h1 className={s.detailTitle}>{n.title}</h1>
        <p className={s.date}>
          <Icon name="calendar" size={18} />
          {longDate(n.created)}
        </p>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {first && <img className={s.photoMain} src={`${photoUrl(first.key)}?t=${token}`} alt={`${n.title} 사진 1`} />}
      {rest.length > 0 && (
        <div className={s.photoRow}>
          {rest.map((p, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={p.key} src={`${photoUrl(p.key)}?t=${token}`} alt={`${n.title} 사진 ${i + 2}`} />
          ))}
        </div>
      )}
      <NoticeBody body={n.body} bodyHtml={n.bodyHtml} token={token} />
      <NoticeFiles files={files} token={token} />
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
          <StaffAvatar userId={author.userId} photoKey={author.photoKey} size={44} token={token} />
          <div>
            <p style={{ fontWeight: 700 }}>{n.author}</p>
            <p className={s.muted}>{fullDate(n.created)}</p>
          </div>
        </div>
      )}
      <p className={s.readDone} role="status">
        <Icon name="check" size={20} stroke={2.6} />
        확인했어요 · {stamp(n.readAt)}
      </p>
    </div>
  );
}

function InvalidLink() {
  return (
    <div className={s.placeholder} style={{ display: "grid", minHeight: "60dvh" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/illust/empty.png" alt="" width={260} height={132} style={{ borderRadius: 20, margin: "0 auto" }} />
      <p style={{ fontWeight: 700, color: "var(--navy)" }}>열 수 없는 링크예요</p>
      <p>링크가 잘못되었거나 만료되었어요. 선생님께 다시 받아 주세요.</p>
    </div>
  );
}

export default function GuardianLinkPage({ params }: PageProps<"/n/[token]">) {
  return (
    <main className={s.screen}>
      <header style={{ padding: "16px 20px", borderBottom: "1px solid var(--line)" }}>
        <Logo />
      </header>
      <Suspense>
        <Opened params={params} />
      </Suspense>
    </main>
  );
}
