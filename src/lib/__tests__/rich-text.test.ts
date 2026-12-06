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
