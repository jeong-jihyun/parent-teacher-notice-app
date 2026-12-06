# 2단계 · 엔진 규칙 TypeScript 이식

## 결정 사항 (사전 질의로 확정)
- 기존 CLI는 TS 개발용 스크립트로 이식(`npm run cli`), 테스트 8개 모두 이식
- 검수는 엔진 점검 화면(`/dev/engine`)을 배포해 진행
- 앱 이름은 가칭 「다정한 알림장」 유지(확정 대기)

## 이번 단계 작업
- `src/engine`: errors(오류 코드=API 설계서 5장), types, repo(Repo·PhotoStore 인터페이스 + 메모리 구현, 트랜잭션), photos(sharp), guardians(반·보호자·CSV), notify(publish·openByToken·retryFailed·status)
- 오류에 코드 부여: VALIDATION_ERROR, PHOTO_CONSENT_REQUIRED, CLASS_OR_NOTICE_NOT_FOUND, PHOTO_TOO_LARGE, UNSUPPORTED_PHOTO_TYPE, INVALID_GUARDIAN_TOKEN, CONFLICT
- 개발용 CLI(`src/cli/main.ts`, JSON 파일 저장), 엔진 점검 화면 `/dev/engine`
- Python 코드(`noticeapp/`, `tests/`, `requirements.txt`) 삭제, CLAUDE.md·README·SKILL.md·docs/design.md 갱신
- 진행 현황에 '검수 중' 상태와 검수 화면 바로가기 추가

## 기존 엔진과 달라진 점
- 전달 상태값: 대기/전달/실패/읽음 → queued/sent/failed/read(화면에는 한국어 라벨)
- 사진: EXIF 회전 정보를 지우기 전에 픽셀에 반영(세로 사진이 눕지 않게)
- 사진 저장 후 DB 저장이 실패하면 올린 사진도 지움('아무것도 저장하지 않음' 강화)
- 알림장·전달 저장을 하나의 트랜잭션으로 처리(API 설계서 6장)
- 사진 처리는 파일 경로 대신 바이트를 받아 보관소(PhotoStore)에 저장

## 확인 결과
- `npm test` 11개 통과(기존 이식 8 + 점검 화면 1 + 진행표 2), lint·typecheck·build 통과
- 규칙을 일부러 끄면 해당 테스트가 실패하는 것 확인(동의 차단 해제 → 2개 실패, 최초 읽음 해제 → 1개 실패)
- `/dev/engine` 360·590·1280px에서 8/8 통과, 가로 넘침 없음

## 기존 Python 엔진과 동작 비교 (같은 입력, 함수 직접 호출)
기존 커밋(1e29453)의 Python 엔진과 TS 엔진에 같은 시나리오 24개를 실행해 결과를 비교: **23개 일치, 1개 의도된 차이**
- 일치: 동의 차단·아이 이름 없음/없는 아이·없는 반·빈 제목·제목 61자·본문 2,001자·전화번호 8/12자리·중복 보호자·막힌 뒤 저장 0건·사진 정제(JPEG 1280×960, EXIF 0)·발송 3건 중 1건 실패·링크 3개 서로 다름·토큰 16자·메시지 첫 줄 형식·현황·재시도·재시도 후 현황·열람·재열람 시 최초 시각 유지·읽은 뒤 현황·잘못된 링크·없는 알림장
- 차이(의도): 아이 이름 없음 안내 문구. 앱 화면에는 `--kids` 옵션이 없으므로 "사진에 나온 아이 이름을 알려 주세요(사진 동의 확인용, CLI는 --kids)"로 변경
