# 설계 요약
store(SQLite) → photos(EXIF 제거) → notify(동의 확인·전달·읽음) → cli. 설계 문서(드라이브)는 읽지 않고 시트 한 줄 설명으로 범위를 잡았다.
범위 밖: 실제 발송, 보호자 화면, 로그인, 법률 검토.

---
# 2026-12 갱신 (2단계)
Python 엔진(store/photos/notify/cli)은 TypeScript `src/engine`으로 이식하고 삭제했다. 저장소는 `Repo`/`PhotoStore` 인터페이스로 분리(메모리 → 4단계 Neon, 7단계 Vercel Blob). 진행 기록은 `docs/progress/` 참고.
