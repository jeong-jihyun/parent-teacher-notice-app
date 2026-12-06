import { describe, expect, it } from "vitest";
import { noticeMail, noticeSms, smsBytes, SMS_LIMIT, verifyMail, verifySms } from "../send/templates";

describe("메일·문자 템플릿", () => {
  it("인증번호 문자는 단문(90바이트) 안에 들어간다", () => {
    const t = verifySms("123456");
    expect(t).toContain("123456");
    expect(smsBytes(t)).toBeLessThanOrEqual(SMS_LIMIT);
  });
  it("알림장 문자는 긴 제목을 줄여 단문 안에 맞춘다", () => {
    const t = noticeSms({ className: "햇살반", title: "숲 체험 활동 안내 및 준비물 안내와 귀가 시간 변경 안내드립니다", link: "https://x.test/n/AAAAAAAAAAAAAAAA", important: true });
    expect(smsBytes(t)).toBeLessThanOrEqual(SMS_LIMIT);
    expect(t).toContain("…");
    expect(t.endsWith("https://x.test/n/AAAAAAAAAAAAAAAA")).toBe(true);
  });
  it("메일은 서식(HTML)과 글자판(text)을 함께 만들고, 넣은 값은 이스케이프한다", () => {
    const m = verifyMail("654321");
    expect(m.subject).toContain("654321");
    expect(m.html).toContain(">654321<");
    expect(m.text).toContain("654321");
    const n = noticeMail({ orgName: "가짜기관", className: "햇살반", title: "<b>제목</b>", preview: "내용", link: "https://x.test/n/A" });
    expect(n.html).toContain("&lt;b&gt;제목&lt;/b&gt;");
    expect(n.html).not.toContain("<b>제목</b>");
  });
});
