# PRJ-0030 규칙
- 실제 발송 금지(sender 주입). 예외: 최고관리자 본인 확인 인증번호(문자·이메일, `src/server/send`)만 실제 발송. 사진은 동의 확인 → EXIF 제거 순서. 동의 없는 아이가 있으면 아무것도 저장하지 않는다.
- 아동 정보를 다루므로 실제 이름·전화번호를 저장소에 넣지 않는다(sample은 가짜).
- 시험: `npm test`(Vitest). 기존 Python 테스트 8개는 `src/engine/__tests__/engine.test.ts`로 이식되어 기준 회귀 테스트로 유지한다.
- 엔진 규칙은 `src/engine`(저장소 인터페이스 `Repo`/`PhotoStore`에만 의존). 개발용 CLI: `npm run cli`.
- 진행 기록은 `docs/progress.md`(4단계). 단계 끝마다 배포 후 사용자 승인. 검수 요청은 볼 화면·결정할 것만, 동작 검증은 직접 하고 결과 보고.
- 디자인은 「다정한 알림장」 컨셉(청록·민트), 일러스트는 `public/illust`.
- 사진 고르기는 어느 화면이든 `src/features/PhotoFileInput`(accept="image/*", 버튼에서 ref.click())만 쓴다. 따로 input을 만들면 휴대폰에서 갤러리가 빠질 수 있다.
- 버튼을 조건 미충족으로 꺼 두지 않는다(진행 중일 때만 끔). 눌렀을 때 `src/features/NeedDialog`로 부족한 점을 알려 준다.
- 앨범(사진·영상)은 아이 고르기 없이 올린다(사용자 결정 2026-12-06). 알림장 사진의 아이 고르기는 `src/features/KidPicker`를 쓴다.
