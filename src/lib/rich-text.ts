/**
 * 알림장 서식 본문. 에디터가 보낸 HTML은 믿지 않고 서버에서 허용 목록으로 다시 정제한다.
 * 사진은 본문에 넣지 않는다(사진 동의 확인을 거치는 사진 첨부로만 올린다).
 */
import sanitizeHtml from "sanitize-html";

/** 에디터 색 팔레트(다정한 알림장 컨셉) */
export const TEXT_COLORS = ["#22304a", "#12868a", "#d64c55", "#e08a00", "#2f6fd6", "#8a4fd0"] as const;
export const HIGHLIGHTS = ["#fff3b0", "#d9f4f3", "#fde2e7", "#e6f0ff"] as const;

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

export function sanitizeNoticeHtml(html: string): string {
  const clean = sanitizeHtml(html, {
    allowedTags: ["p", "br", "strong", "b", "em", "i", "u", "s", "h2", "h3", "ul", "ol", "li", "blockquote", "a", "span", "mark", "hr"],
    allowedAttributes: { a: ["href", "target", "rel"], span: ["style"], mark: ["style", "data-color"] },
    allowedSchemes: ["http", "https", "mailto", "tel"],
    allowedStyles: { span: { color: [/.*/] }, mark: { "background-color": [/.*/] } },
    transformTags: {
      a: (tag, attribs) => ({ tagName: "a", attribs: { href: attribs.href ?? "#", target: "_blank", rel: "noopener noreferrer nofollow" } }),
      b: "strong",
      i: "em",
      h1: "h2",
    },
    exclusiveFilter: (frame) => frame.tag === "span" && !frame.attribs.style,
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
