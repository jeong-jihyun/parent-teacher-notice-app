# PRJ-0030 규칙
- 실제 발송 금지(sender 주입). 사진은 동의 확인 → EXIF 제거 순서. 동의 없는 아이가 있으면 아무것도 저장하지 않는다.
- 아동 정보를 다루므로 실제 이름·전화번호를 저장소에 넣지 않는다(sample은 가짜).
- 시험: `npm test`(Vitest). 기존 Python 테스트 8개는 `src/engine/__tests__/engine.test.ts`로 이식되어 기준 회귀 테스트로 유지한다.
- 엔진 규칙은 `src/engine`(저장소 인터페이스 `Repo`/`PhotoStore`에만 의존). 개발용 CLI: `npm run cli`.
- 단계별 진행 기록은 `docs/progress/stage-NN.md`. 각 단계는 사용자 검수 승인 후 다음 단계로 넘어간다.
