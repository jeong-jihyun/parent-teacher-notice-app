# PRJ-0030 학부모-교사 알림장 앱

학원·어린이집 공지와 사진을 반 단위로 올리고, 보호자별 개인 링크로 전달·읽음 확인을 하는 앱입니다. Next.js(TypeScript)로 개발 중입니다(진행 기록: `docs/progress.md`). **문자·푸시는 실제로 보내지 않습니다**(발송 함수를 꽂는 구조).

- 배포(개발 미리보기): https://parent-teacher-notice-app.vercel.app
- 지금은 체험용 데이터(가짜 이름)로 동작하며, 마이 탭에서 '보호자로 보기 / 선생님으로 보기'를 바꿀 수 있습니다.

## 개발
```
npm install
npm run dev          # 개발 서버
npm test             # Vitest (기존 엔진 회귀 테스트 8개 포함)
npm run lint && npm run typecheck && npm run build
```

## 개발용 CLI
```
npm run cli -- --db n.json import-guardians sample/guardians.csv      # 반,아이,보호자,전화,사진동의(Y/N)
npm run cli -- --db n.json publish 해님반 --title "소풍 안내" --body "금요일 소풍입니다" --photo sample/photo1.jpg --kids 김하늘,박구름
npm run cli -- --db n.json status 1
```

## 지키는 것
- 사진에 나온 아이의 보호자가 **사진 공개 동의(Y)** 를 안 했으면 올리기를 막고 아무것도 저장하지 않습니다. 아이 이름을 안 알려도 막습니다.
- 사진은 저장 전에 위치·기기 정보(EXIF)를 지우고 긴 변 1280px로 줄입니다. JPEG/PNG, 8MB 이하만. 회전 정보는 지우기 전에 픽셀에 반영합니다.
- 링크는 보호자·알림장마다 다른 무작위 토큰(96비트)입니다. 처음 연 시각만 읽음으로 기록합니다.
- 전달 실패는 표시되고 `retryFailed`로 다시 보냅니다.

## 구조
- `src/engine` — 업무 규칙(저장소 인터페이스 `Repo`, `PhotoStore`에만 의존). 현재는 메모리 구현, 4단계 Neon Postgres, 7단계 Vercel Blob 구현 예정
- `src/app` — 화면과 API(Next.js App Router), `src/ui`·`src/features` — 공통 컴포넌트·화면 조각, `public/illust` — 일러스트
- `src/cli` · `scripts/cli.ts` — 개발용 명령줄 도구

## 아직 없는 것
- 실제 문자·카카오 알림톡·앱 푸시 발송
- 얼굴 자동 인식은 없음: 사진 속 아이 이름은 교사가 직접 입력해야 하며 틀리면 막지 못함
- 개인정보보호법 등 법적 요건(동의서 양식·보관 기간)은 별도 검토 필요
- 앱스토어/구글플레이 등록
