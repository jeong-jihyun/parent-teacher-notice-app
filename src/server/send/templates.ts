/**
 * 메일·문자 템플릿(「다정한 알림장」 청록·민트).
 * 메일: 표(table) 배치 + 인라인 스타일(메일 앱 호환). 문자: 90바이트(단문) 안에 맞춘다.
 */
const SITE = process.env.APP_URL || "https://parent-teacher-notice-app.vercel.app";
const C = { teal: "#20a9ab", tealStrong: "#12868a", mint: "#eafbf7", sky: "#e6f5f9", navy: "#1e3352", text: "#22304a", muted: "#8a94a6", line: "#e8edf2" };

const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export type Mail = { subject: string; html: string; text: string };

/** 공통 메일 틀: 머리(로고) · 본문 카드 · 꼬리(안내) */
export function mailLayout(o: { preheader: string; heading: string; content: string; footnote?: string }) {
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(o.heading)}</title></head>
<body style="margin:0;padding:0;background:${C.sky};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(o.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.sky};padding:28px 12px;">
<tr><td align="center">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
    <tr><td style="padding:0 4px 16px;">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td style="vertical-align:middle;"><img src="${SITE}/illust/logo.png" width="36" height="36" alt="" style="display:block;border-radius:8px;border:0;"></td>
        <td style="vertical-align:middle;padding-left:10px;font:800 18px/1.2 'Apple SD Gothic Neo','Malgun Gothic',sans-serif;color:${C.navy};">다정한 알림장</td>
      </tr></table>
    </td></tr>
    <tr><td style="background:#ffffff;border-radius:20px;box-shadow:0 4px 16px rgba(30,51,82,0.06);overflow:hidden;">
      <div style="height:6px;background:${C.teal};border-radius:20px 20px 0 0;"></div>
      <div style="padding:28px 28px 30px;font:400 15px/1.7 'Apple SD Gothic Neo','Malgun Gothic',sans-serif;color:${C.text};">
        <h1 style="margin:0 0 14px;font-size:21px;line-height:1.4;font-weight:800;color:${C.navy};">${esc(o.heading)}</h1>
        ${o.content}
      </div>
    </td></tr>
    <tr><td style="padding:18px 8px 0;font:400 12px/1.6 'Apple SD Gothic Neo','Malgun Gothic',sans-serif;color:${C.muted};text-align:center;">
      ${o.footnote ? `${esc(o.footnote)}<br>` : ""}이 메일은 발신 전용입니다. · <a href="${SITE}" style="color:${C.tealStrong};text-decoration:none;">다정한 알림장</a>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;
}

const button = (href: string, label: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 4px;"><tr><td style="background:${C.teal};border-radius:14px;"><a href="${href}" style="display:inline-block;padding:13px 26px;font:700 15px 'Apple SD Gothic Neo','Malgun Gothic',sans-serif;color:#ffffff;text-decoration:none;">${esc(label)}</a></td></tr></table>`;

/** 최고관리자 인증번호 메일 */
export function verifyMail(code: string): Mail {
  const content = `
    <p style="margin:0 0 18px;">최고관리자 확인을 위한 인증번호예요. 앱 화면에 아래 6자리를 넣어 주세요.</p>
    <div style="background:${C.mint};border:1.5px dashed ${C.teal};border-radius:16px;padding:18px 12px;text-align:center;">
      <div style="font:600 12px 'Apple SD Gothic Neo','Malgun Gothic',sans-serif;color:${C.tealStrong};letter-spacing:1px;">인증번호</div>
      <div style="margin-top:6px;font:800 34px/1.2 'SFMono-Regular',Menlo,Consolas,monospace;letter-spacing:8px;color:${C.navy};">${esc(code)}</div>
    </div>
    <p style="margin:16px 0 0;font-size:13px;color:${C.muted};">⏱ 10분 동안만 쓸 수 있어요. 5번 틀리면 새로 받아야 해요.</p>
    ${button(`${SITE}/start?verify=1`, "인증번호 넣으러 가기")}`;
  return {
    subject: `[다정한 알림장] 인증번호 ${code}`,
    html: mailLayout({ preheader: `인증번호 ${code} · 10분 안에 입력해 주세요`, heading: "최고관리자 인증번호", content, footnote: "본인이 요청하지 않았다면 이 메일을 무시해 주세요. 번호를 다른 사람에게 알려 주지 마세요." }),
    text: `[다정한 알림장] 최고관리자 인증번호\n\n인증번호: ${code}\n10분 안에 입력해 주세요.\n\n본인이 요청하지 않았다면 이 메일을 무시해 주세요.\n${SITE}/start?verify=1`,
  };
}

/** 가입·비밀번호 재설정 인증번호 메일 */
export function emailCodeMail(purpose: "signup" | "reset", code: string): Mail {
  const what = purpose === "signup" ? "가입" : "비밀번호 다시 정하기";
  const content = `
    <p style="margin:0 0 18px;">${what}을 위한 인증번호예요. 화면에 아래 6자리를 넣어 주세요.</p>
    <div style="background:${C.mint};border:1.5px dashed ${C.teal};border-radius:16px;padding:18px 12px;text-align:center;">
      <div style="font:600 12px 'Apple SD Gothic Neo','Malgun Gothic',sans-serif;color:${C.tealStrong};letter-spacing:1px;">인증번호</div>
      <div style="margin-top:6px;font:800 34px/1.2 'SFMono-Regular',Menlo,Consolas,monospace;letter-spacing:8px;color:${C.navy};">${esc(code)}</div>
    </div>
    <p style="margin:16px 0 0;font-size:13px;color:${C.muted};">⏱ 10분 동안만 쓸 수 있어요.</p>`;
  return {
    subject: `[다정한 알림장] ${what} 인증번호 ${code}`,
    html: mailLayout({ preheader: `${what} 인증번호 ${code}`, heading: `${what} 인증번호`, content, footnote: "본인이 요청하지 않았다면 이 메일을 무시해 주세요." }),
    text: `[다정한 알림장] ${what} 인증번호: ${code}\n10분 안에 입력해 주세요.\n본인이 요청하지 않았다면 무시해 주세요.`,
  };
}

/** 알림장 도착 안내 메일(보호자용, 실제 발송은 아직 하지 않음 — 발송 함수를 꽂을 때 사용) */
export function noticeMail(o: { orgName: string; className: string; title: string; preview: string; link: string; important?: boolean }): Mail {
  const content = `
    <p style="margin:0 0 6px;font-size:13px;font-weight:700;color:${C.tealStrong};">${esc(o.orgName)} · ${esc(o.className)}${o.important ? ` <span style="background:#fdecee;color:#d64c55;border-radius:999px;padding:2px 8px;font-size:12px;">필독</span>` : ""}</p>
    <p style="margin:0 0 12px;font-size:18px;font-weight:800;color:${C.navy};">${esc(o.title)}</p>
    <p style="margin:0;padding:14px 16px;background:${C.mint};border-radius:14px;color:${C.text};">${esc(o.preview)}</p>
    ${button(o.link, "알림장 열어 보기")}`;
  return {
    subject: `[${o.className}] ${o.title}`,
    html: mailLayout({ preheader: o.preview.slice(0, 80), heading: "새 알림장이 도착했어요", content, footnote: "링크는 보호자님 한 분만을 위한 주소예요. 다른 사람에게 전달하지 마세요." }),
    text: `[${o.className}] ${o.title}\n\n${o.preview}\n\n열어 보기: ${o.link}`,
  };
}

// ===== 문자 =====
/** 문자 바이트 수(한글 2바이트, 영문·숫자 1바이트) — 90바이트까지 단문(SMS) */
export function smsBytes(text: string) {
  let n = 0;
  for (const ch of text) n += ch.charCodeAt(0) > 0x7f ? 2 : 1;
  return n;
}
export const SMS_LIMIT = 90;

/** 최고관리자 인증번호 문자(단문) */
export function verifySms(code: string) {
  return `[다정한 알림장]\n인증번호 [${code}]\n10분 안에 입력해 주세요.\n본인 요청이 아니면 무시하세요.`;
}

/** 알림장 도착 안내 문자(제목이 길면 줄여서 단문 안에 맞춤) */
export function noticeSms(o: { className: string; title: string; link: string; important?: boolean }) {
  const head = `[${o.className}]${o.important ? "[필독]" : ""} `;
  const tail = `\n${o.link}`;
  let title = o.title;
  while (title.length > 1 && smsBytes(head + title + tail) > SMS_LIMIT) title = title.slice(0, -1);
  if (title !== o.title) title = title.slice(0, -1) + "…";
  return head + title + tail;
}
