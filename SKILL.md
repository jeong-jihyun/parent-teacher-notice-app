---
name: parent-teacher-notice-app
description: 반별 알림장과 사진을 올리고(아이별 사진 동의 확인, 위치정보 제거) 보호자별 링크로 전달·읽음 확인을 하는 학부모-교사 알림장 앱(Next.js). 사용자가 학부모-교사 알림장 앱 개발을 요청할 때 사용.
---
# 학부모-교사 알림장
- 엔진: `src/engine` (publish / openByToken / retryFailed / status, cleanPhoto, importGuardiansCsv)
- 개발용 CLI: `npm run cli -- --db n.json import-guardians|publish|status`
- 실제 발송은 하지 않는다. 한계는 README 참고.
