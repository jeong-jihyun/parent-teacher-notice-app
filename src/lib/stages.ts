/** 개발 단계 진행표. 단계가 끝날 때마다 done을 갱신한다. */
export type Stage = { no: number; title: string; done: boolean };

export const CURRENT_STAGE = 1;

export const STAGES: Stage[] = [
  { no: 1, title: "기반 구성 · 첫 배포", done: true },
  { no: 2, title: "엔진 규칙 TypeScript 이식", done: false },
  { no: 3, title: "디자인 시스템", done: false },
  { no: 4, title: "DB 연결 (Neon)", done: false },
  { no: 5, title: "교사 로그인 · 초대 코드", done: false },
  { no: 6, title: "반 · 보호자 관리", done: false },
  { no: 7, title: "사진 업로드", done: false },
  { no: 8, title: "알림장 작성 · 게시", done: false },
  { no: 9, title: "목록 · 보호자 열람 · 읽음 확인", done: false },
  { no: 10, title: "점검 · 최종 배포", done: false },
];

export function progress(stages: Stage[] = STAGES) {
  const done = stages.filter((s) => s.done).length;
  return { done, total: stages.length, percent: Math.round((done / stages.length) * 100) };
}
