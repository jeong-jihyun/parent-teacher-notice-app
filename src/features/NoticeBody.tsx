import { sanitizeNoticeHtml, withPhotoUrls, withYoutube } from "@/lib/rich-text";
import s from "@/app/(app)/screens.module.css";

const photoSrc = (key: string, token?: string) => `/api/photos/${encodeURIComponent(key)}${token ? `?t=${token}` : ""}`;

/** 알림장 본문: 서식이 있으면 (한 번 더 정제해) 서식으로, 없으면 글자 그대로. token은 개인 링크로 볼 때 사진 권한용 */
export function NoticeBody({ body, bodyHtml, token }: { body: string; bodyHtml?: string | null; token?: string }) {
  if (bodyHtml) {
    const html = withYoutube(withPhotoUrls(sanitizeNoticeHtml(bodyHtml), (k) => photoSrc(k, token)));
    return <div className={`${s.body} ${s.rich}`} dangerouslySetInnerHTML={{ __html: html }} />;
  }
  return <p className={s.body}>{body}</p>;
}
