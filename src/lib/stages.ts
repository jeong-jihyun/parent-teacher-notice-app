/** 개발 단계 진행표. 단계가 끝날 때마다 done을 갱신한다. */
export type StageState = "done" | "review" | "todo";
export type Stage = { no: number; title: string; state: StageState; summary: string; reviewLink?: string };

export const STATE_LABEL: Record<StageState, string> = { done: "✓ 완료", review: "검수 중", todo: "예정" };

export const CURRENT_STAGE = 2;

export const STAGES: Stage[] = [
  { no: 1, title: "기반 구성 · 첫 배포", state: "done", summary: "Next.js 골격, 진행 현황 화면, 헬스체크 API, Vitest 설정, Vercel 자동 배포 연결. 폴드폰 펼친 화면 2단 레이아웃." },
  { no: 2, title: "엔진 규칙 TypeScript 이식", state: "review", summary: "사진 동의 차단, 개인 토큰, 최초 읽음, 재시도 규칙과 테스트 8개를 TypeScript로 옮기고 Python 코드를 삭제. 엔진 점검 화면에서 규칙 8가지를 실제로 실행해 확인할 수 있음.", reviewLink: "/dev/engine" },
  { no: 3, title: "디자인 시스템", state: "todo", summary: "컬러·글꼴·간격 토큰과 공통 컴포넌트 6종(버튼, 알림장 카드, 상태 표시, 입력창, 동의 안내, 내비게이션)." },
  { no: 4, title: "DB 연결 (Neon)", state: "todo", summary: "Neon Postgres 스키마, 표준 오류 형식 { code, message, details, requestId }, 가짜 데모 데이터." },
  { no: 5, title: "교사 로그인 · 초대 코드", state: "todo", summary: "구글·카카오·네이버 소셜 로그인, 초대 코드로 반 배정, 반별 접근 권한." },
  { no: 6, title: "반 · 보호자 관리", state: "todo", summary: "CSV 가져오기와 행별 검증, 보호자 목록, 사진 동의 상태(전화번호 가림)." },
  { no: 7, title: "사진 업로드", state: "todo", summary: "JPEG/PNG·8MB 검사, EXIF 제거와 긴 변 1280px 축소, Vercel Blob 저장." },
  { no: 8, title: "알림장 작성 · 게시", state: "todo", summary: "동의 사전검사, 게시 전 확인 단계, 동의 없는 아이가 있으면 아무것도 저장하지 않음." },
  { no: 9, title: "목록 · 보호자 열람 · 읽음 확인", state: "todo", summary: "홈·알림장·공지 탭, 보호자 개인 링크 열람과 최초 읽음 기록, 읽음 현황과 재시도(모의 발송)." },
  { no: 10, title: "점검 · 최종 배포", state: "todo", summary: "접근성·보안 점검, 통합 테스트, README 정리, 최종 배포." },
];

export function progress(stages: Stage[] = STAGES) {
  const done = stages.filter((s) => s.state === "done").length;
  return { done, total: stages.length, percent: Math.round((done / stages.length) * 100) };
}
