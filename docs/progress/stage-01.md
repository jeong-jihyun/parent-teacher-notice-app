# 1단계 · 기반 구성 / 첫 배포

## 결정 사항 (사전 질의로 확정)
- Next.js 풀스택(App Router, TypeScript) + Vercel 배포, main 직접 커밋
- DB: Neon Postgres(4단계), 사진: Vercel Blob(7단계)
- 교사 로그인: 구글·카카오·네이버 소셜 로그인 + 초대 코드로 반 배정(5단계), 보호자는 개인 링크 토큰
- 디자인: 디자인 시스템 문서 토큰 + '다정한 알림장' 이미지 화면 구성(3단계)
- 기존 Python 엔진은 2단계에서 TypeScript로 이식 후 삭제(테스트 8개도 이식)

## 이번 단계 작업
- Next.js 16 골격(`src/app`), 한국어 레이아웃·모바일 viewport(최대 480px 캔버스, safe-area)
- 진행 현황 화면(`/`)과 하단 탭 자리표시, 헬스체크 API(`/api/health`)
- Vitest 설정(`npm test`), 타입 검사(`npm run typecheck`), 기존 pytest(`npm run test:legacy`) 병행 유지
- 실제 발송 없음, 가짜 데이터만 사용(CLAUDE.md 규칙 유지)

## 확인 결과
- `npm test` 2개 통과, `npm run lint`·`typecheck`·`build` 통과, `python -m pytest -q` 8개 통과
