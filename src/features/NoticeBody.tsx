import { sanitizeNoticeHtml } from "@/lib/rich-text";
import s from "@/app/(app)/screens.module.css";

/** 알림장 본문: 서식이 있으면 (한 번 더 정제해) 서식으로, 없으면 글자 그대로 */
export function NoticeBody({ body, bodyHtml }: { body: string; bodyHtml?: string | null }) {
  if (bodyHtml) return <div className={`${s.body} ${s.rich}`} dangerouslySetInnerHTML={{ __html: sanitizeNoticeHtml(bodyHtml) }} />;
  return <p className={s.body}>{body}</p>;
}
