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
