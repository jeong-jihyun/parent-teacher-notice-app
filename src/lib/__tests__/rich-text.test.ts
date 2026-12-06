import { describe, expect, it } from "vitest";
import { htmlToText, sanitizeNoticeHtml } from "../rich-text";

describe("알림장 서식 본문 정제", () => {
  it("허용한 서식은 남기고 위험한 것은 지운다", () => {
    const out = sanitizeNoticeHtml(
      '<p><strong>굵게</strong> <u>밑줄</u><script>alert(1)</script><img src=x onerror=alert(1)></p><p onclick="x()"><a href="javascript:alert(1)">링크</a> <a href="https://example.test">좋은 링크</a></p>',
    );
    expect(out).toContain("<strong>굵게</strong>");
    expect(out).toContain("<u>밑줄</u>");
    expect(out).not.toMatch(/script|onerror|onclick|<img|javascript:/i);
    expect(out).toContain('href="https://example.test" target="_blank" rel="noopener noreferrer nofollow"');
  });
  it("팔레트에 있는 색만 남긴다", () => {
    expect(sanitizeNoticeHtml('<p><span style="color: #d64c55">빨강</span></p>')).toContain('style="color:#d64c55"');
    expect(sanitizeNoticeHtml('<p><span style="color: rgb(214, 76, 85)">빨강</span></p>')).toContain('style="color:#d64c55"');
    expect(sanitizeNoticeHtml('<p><span style="color: #000001; position:fixed">x</span></p>')).not.toContain("style");
  });
  it("글자만 뽑을 때 줄과 목록을 지킨다", () => {
    expect(htmlToText("<p>첫 줄</p><ul><li>물통</li><li>모자</li></ul><p>A &amp; B</p>")).toBe("첫 줄\n• 물통\n• 모자\nA & B");
  });
});

describe("본문 사진", () => {
  it("앱이 관리하는 사진만 남기고 외부·data 이미지는 버린다", () => {
    const out = sanitizeNoticeHtml('<img data-photo="0" src="blob:x"><img src="https://evil.test/a.png"><img src="data:image/png;base64,AAA"><img data-photo-key="notices/ab-c.jpg" onerror="x()">');
    expect(out).toBe('<img data-photo="0" /><img data-photo-key="notices/ab-c.jpg" />');
  });
  it("저장된 열쇠를 권한에 맞춘 주소로 바꾼다", async () => {
    const { withPhotoUrls, inlinePhotoKeys } = await import("../rich-text");
    const html = '<p>a</p><img data-photo-key="notices/k1.jpg" />';
    expect(withPhotoUrls(html, (k) => `/api/photos/${encodeURIComponent(k)}?t=T`)).toContain('src="/api/photos/notices%2Fk1.jpg?t=T"');
    expect([...inlinePhotoKeys(html)]).toEqual(["notices/k1.jpg"]);
  });
});

describe("유튜브 영상", () => {
  it("유튜브 틀만 영상 번호로 남기고 다른 iframe은 버린다", async () => {
    const { withYoutube, youtubeId } = await import("../rich-text");
    expect(youtubeId("https://youtu.be/dQw4w9WgXcQ?t=3")).toBe("dQw4w9WgXcQ");
    expect(youtubeId("https://www.youtube.com/shorts/abcDEF12345")).toBe("abcDEF12345");
    expect(youtubeId("https://evil.test/embed/abcdefghijk")).toBeNull();
    const out = sanitizeNoticeHtml('<div data-youtube-video=""><iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?controls=1" width="640"></iframe></div><iframe src="https://evil.test/x"></iframe><div data-youtube="x&quot;onload"></div>');
    expect(out).toBe('<div data-youtube="dQw4w9WgXcQ"></div>');
    expect(withYoutube(out)).toContain('src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"');
  });
});
