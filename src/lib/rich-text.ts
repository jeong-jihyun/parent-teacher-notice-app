/**
 * 알림장 서식 본문. 에디터가 보낸 HTML은 믿지 않고 서버에서 허용 목록으로 다시 정제한다.
 * 사진은 본문에 넣지 않는다(사진 동의 확인을 거치는 사진 첨부로만 올린다).
 */
import sanitizeHtml from "sanitize-html";

/** 에디터 색 팔레트(다정한 알림장 컨셉) */
export const TEXT_COLORS = ["#22304a", "#12868a", "#d64c55", "#e08a00", "#2f6fd6", "#8a4fd0"] as const;
export const HIGHLIGHTS = ["#fff3b0", "#d9f4f3", "#fde2e7", "#e6f0ff"] as const;

export const PHOTO_KEY = /^[A-Za-z0-9_\-./가-힣]{1,120}$/;
const COLOR_RE = /^#[0-9a-f]{6}$/i;
const ALLOWED_COLORS = new Set<string>([...TEXT_COLORS, ...HIGHLIGHTS].map((c) => c.toLowerCase()));

const keepColor = (v: string) => {
  const m = v.trim().toLowerCase();
  if (COLOR_RE.test(m) && ALLOWED_COLORS.has(m)) return m;
  // 브라우저가 rgb()로 바꿔 보낸 경우
  const rgb = m.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (rgb) {
    const hex = "#" + rgb.slice(1, 4).map((n) => Number(n).toString(16).padStart(2, "0")).join("");
    if (ALLOWED_COLORS.has(hex)) return hex;
  }
  return null;
};

const YT_ID = /^[\w-]{6,20}$/;
/** 유튜브 주소(보기·짧은 주소·embed·shorts) → 영상 번호 */
export function youtubeId(url: string): string | null {
  const m = url.trim().match(/^(?:https?:)?\/\/(?:www\.|m\.|music\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/)|youtu\.be\/|youtube-nocookie\.com\/embed\/)([\w-]{6,20})/i);
  return m ? m[1] : null;
}

export function sanitizeNoticeHtml(html: string): string {
  // 에디터의 유튜브 틀(div > iframe)은 영상 번호만 남긴 자리표시로 바꾼다. 다른 iframe은 모두 버린다.
  html = html.replace(/<div[^>]*data-youtube-video[^>]*>\s*(<iframe[^>]*>\s*<\/iframe>)?\s*<\/div>|<iframe[^>]*>\s*<\/iframe>/gi, (m) => {
    const src = m.match(/src="([^"]+)"/i)?.[1] ?? "";
    const id = youtubeId(src);
    return id ? `<div data-youtube="${id}"></div>` : "";
  });
  const clean = sanitizeHtml(html, {
    allowedTags: ["p", "br", "strong", "b", "em", "i", "u", "s", "h2", "h3", "ul", "ol", "li", "blockquote", "a", "span", "mark", "hr", "img", "div"],
    allowedAttributes: { a: ["href", "target", "rel"], span: ["style"], mark: ["style", "data-color"], img: ["data-photo", "data-photo-key"], div: ["data-youtube"] },
    allowedSchemes: ["http", "https", "mailto", "tel"],
    allowedStyles: { span: { color: [/.*/] }, mark: { "background-color": [/.*/] } },
    transformTags: {
      a: (tag, attribs) => ({ tagName: "a", attribs: { href: attribs.href ?? "#", target: "_blank", rel: "noopener noreferrer nofollow" } }),
      b: "strong",
      i: "em",
      h1: "h2",
    },
    exclusiveFilter: (frame) =>
      (frame.tag === "span" && !frame.attribs.style) ||
      (frame.tag === "div" && !YT_ID.test(frame.attribs["data-youtube"] ?? "")) ||
      // 사진은 앱이 저장한 사진만(올릴 때: 순서 번호, 저장 뒤: 열쇠). 외부 주소·data: 이미지는 버린다.
      (frame.tag === "img" && !/^\d{1,2}$/.test(frame.attribs["data-photo"] ?? "") && !PHOTO_KEY.test(frame.attribs["data-photo-key"] ?? "")),
  });
  // 허용하지 않은 색은 지운다
  return clean
    .replace(/style="color:\s*([^";]+);?"/g, (_m, c) => (keepColor(c) ? `style="color:${keepColor(c)}"` : ""))
    .replace(/style="background-color:\s*([^";]+);?"/g, (_m, c) => (keepColor(c) ? `style="background-color:${keepColor(c)}"` : ""))
    .replace(/<p><\/p>/g, "<p><br></p>")
    .trim();
}

/** 서식 본문 → 글자만(줄바꿈 유지). 길이 규칙·미리보기·문자 발송용 */
export function htmlToText(html: string): string {
  return sanitizeHtml(
    html
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|h2|h3|li|blockquote)>/gi, "\n")
      .replace(/<li>/gi, "• "),
    { allowedTags: [], allowedAttributes: {} },
  )
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** 본문에 들어간 사진 열쇠들(첨부 사진 목록에서 중복으로 보이지 않게) */
export function inlinePhotoKeys(html: string | null | undefined): Set<string> {
  return new Set([...(html ?? "").matchAll(/data-photo-key="([^"]+)"/g)].map((m) => m[1]));
}

/** 저장된 본문의 사진 열쇠 → 실제 주소(보는 사람 권한에 맞춘 주소를 만들어 넣는다) */
export function withPhotoUrls(html: string, url: (key: string) => string): string {
  return html.replace(/<img[^>]*data-photo-key="([^"]+)"[^>]*>/g, (_m, key: string) =>
    PHOTO_KEY.test(key) ? `<img src="${url(key).replace(/"/g, "&quot;")}" alt="알림장 사진" loading="lazy">` : "",
  );
}

/** 저장된 유튜브 자리표시 → 보여 줄 때 영상 틀(쿠키를 남기지 않는 주소) */
export function withYoutube(html: string): string {
  return html.replace(/<div data-youtube="([\w-]{6,20})"><\/div>/g, (_m, id: string) =>
    `<div class="notice-yt"><iframe src="https://www.youtube-nocookie.com/embed/${id}" title="유튜브 영상" loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`,
  );
}

/** 고칠 때 에디터가 알아보는 유튜브 틀로 되돌린다 */
export function youtubeForEditor(html: string): string {
  return html.replace(/<div data-youtube="([\w-]{6,20})"><\/div>/g, (_m, id: string) => `<div data-youtube-video><iframe src="https://www.youtube-nocookie.com/embed/${id}"></iframe></div>`);
}
