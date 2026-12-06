/**
 * 엔진 점검(검수용). 회귀 테스트 8개와 같은 규칙을 가짜 데이터·메모리 저장소로 실제 실행해 결과를 돌려준다.
 * 실제 발송·DB 저장은 하지 않는다.
 */
import sharp from "sharp";
import { NoticeError } from "./errors";
import { addClass, addGuardian, importGuardiansCsv } from "./guardians";
import { openByToken, publish, retryFailed, status } from "./notify";
import { cleanPhoto } from "./photos";
import { MemoryPhotoStore, MemoryRepo } from "./repo";

export type CheckResult = { no: number; title: string; rule: string; passed: boolean; evidence: string[] };

const FAKE_CSV = "반,아이,보호자,전화,사진동의\n해님반,김하늘,김엄마,010-1111-2222,Y\n해님반,이바다,이아빠,010-3333-4444,N\n해님반,박구름,박엄마,010-5555-6666,Y\n";

async function setup() {
  const repo = new MemoryRepo();
  const photos = new MemoryPhotoStore();
  await addClass(repo, "해님반");
  await addGuardian(repo, "해님반", "김하늘", "김엄마", "010-1111-2222", true);
  await addGuardian(repo, "해님반", "이바다", "이아빠", "010-3333-4444", false);
  await addGuardian(repo, "해님반", "박구름", "박엄마", "010-5555-6666", true);
  return { repo, photos };
}

async function exifPhoto() {
  return new Uint8Array(
    await sharp({ create: { width: 2000, height: 1000, channels: 3, background: { r: 10, g: 20, b: 30 } } })
      .jpeg()
      .withExif({ IFD0: { Make: "SecretPhone" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "37/1 30/1 0/1" } })
      .toBuffer(),
  );
}

/** 막혀야 하는 동작이 NoticeError로 막혔는지 확인하고 안내 문구를 돌려준다. */
async function blocked(p: Promise<unknown>, pattern: RegExp): Promise<[boolean, string]> {
  try {
    await p;
    return [false, "막히지 않음"];
  } catch (e) {
    if (e instanceof NoticeError) return [pattern.test(e.message), `막힘 → "${e.message}"`];
    return [false, `예상치 못한 오류: ${(e as Error).message}`];
  }
}

type Check = { title: string; rule: string; run: () => Promise<{ passed: boolean; evidence: string[] }> };

const masked = (phone: string) => phone.replace(/^(\d{3})\d+(\d{4})$/, "$1-****-$2");

const CHECKS: Check[] = [
  {
    title: "사진 정제",
    rule: "위치·기기 정보(EXIF)를 지우고 긴 변을 1280px로 줄인다",
    run: async () => {
      const src = await exifPhoto();
      const before = await sharp(src).metadata();
      const out = await cleanPhoto("a.jpg", src);
      const after = await sharp(out.data).metadata();
      const hadExif = !!before.exif?.toString("latin1").includes("SecretPhone");
      return {
        passed: hadExif && !after.exif && Math.max(after.width!, after.height!) === 1280,
        evidence: [
          `원본: ${before.width}×${before.height}px, EXIF ${hadExif ? "있음(기기명·GPS)" : "없음"}`,
          `정제본: ${after.width}×${after.height}px, EXIF ${after.exif ? "남아 있음" : "없음"}`,
        ],
      };
    },
  },
  {
    title: "잘못된 사진 거부",
    rule: "손상 파일, JPEG·PNG 외 형식, 8MB 초과를 거부한다",
    run: async () => {
      const gif = new Uint8Array(await sharp({ create: { width: 5, height: 5, channels: 3, background: "#000" } }).gif().toBuffer());
      const r = [
        await blocked(cleanPhoto("x.jpg", new TextEncoder().encode("not an image")), /읽을 수 없/),
        await blocked(cleanPhoto("g.gif", gif), /JPEG·PNG/),
        await blocked(cleanPhoto("big.jpg", new Uint8Array(8 * 1024 * 1024 + 1)), /8MB/),
      ];
      return { passed: r.every(([ok]) => ok), evidence: [`손상 파일: ${r[0][1]}`, `GIF: ${r[1][1]}`, `8MB 초과: ${r[2][1]}`] };
    },
  },
  {
    title: "개인 링크 발송(모의)",
    rule: "반 보호자 전원에게 서로 다른 개인 링크를 만든다",
    run: async () => {
      const { repo, photos } = await setup();
      const sent: [string, string][] = [];
      const r = await publish(repo, photos, { className: "해님반", title: "소풍 안내", body: "금요일 소풍입니다", sender: (ph, m) => void sent.push([ph, m]) });
      const tokens = new Set(sent.map(([, m]) => m.split("/n/")[1]));
      return {
        passed: r.sent === 3 && tokens.size === 3,
        evidence: [`모의 발송 ${r.sent}건(실제 발송 없음), 서로 다른 링크 ${tokens.size}개`, ...sent.map(([ph]) => `→ ${masked(ph)}`)],
      };
    },
  },
  {
    title: "사진 동의 차단",
    rule: "사진 속 아이 중 동의 없는 아이가 있거나 아이 이름이 없으면 막고, 아무것도 저장하지 않는다",
    run: async () => {
      const { repo, photos } = await setup();
      const p = await exifPhoto();
      const base = { className: "해님반", title: "t", body: "b", photos: [{ name: "a.jpg", data: p }] };
      const a = await blocked(publish(repo, photos, { ...base, kidsInPhotos: ["김하늘", "이바다"] }), /이바다/);
      const b = await blocked(publish(repo, photos, { ...base, kidsInPhotos: [] }), /아이 이름/);
      const c = await blocked(publish(repo, photos, { ...base, kidsInPhotos: ["최없음"] }), /반에 없는/);
      const notices = await repo.countNotices();
      const ok = await publish(repo, photos, { ...base, kidsInPhotos: ["김하늘", "박구름"] });
      return {
        passed: a[0] && b[0] && c[0] && notices === 0 && photos.files.size === 1 && ok.photos.length === 1,
        evidence: [
          `이바다(동의 N) 포함: ${a[1]}`,
          `아이 이름 없음: ${b[1]}`,
          `없는 아이: ${c[1]}`,
          `막힌 뒤 저장된 알림장 ${notices}건`,
          `동의한 아이만(김하늘·박구름): 게시 성공, 사진 ${ok.photos.length}장 저장`,
        ],
      };
    },
  },
  {
    title: "최초 읽음 기록",
    rule: "처음 연 시각만 남기고, 잘못된 링크는 열 수 없다",
    run: async () => {
      const { repo, photos } = await setup();
      const r = await publish(repo, photos, { className: "해님반", title: "공지", body: "내용" });
      const [d] = await repo.deliveriesForNotice(r.noticeId);
      await openByToken(repo, d.token, new Date("2026-10-24T09:00:00Z"));
      await openByToken(repo, d.token, new Date("2026-10-25T09:00:00Z"));
      const readAt = (await repo.deliveryByToken(d.token))!.readAt!;
      const st = await status(repo, r.noticeId);
      const bad = await blocked(openByToken(repo, "bad"), /잘못된 링크/);
      return {
        passed: readAt.startsWith("2026-10-24") && st.read === 1 && st.total === 3 && bad[0],
        evidence: [`10/24 열고 10/25 다시 열기 → 기록: ${readAt.slice(0, 10)}`, `현황: 읽음 ${st.read}/${st.total}`, `잘못된 링크: ${bad[1]}`],
      };
    },
  },
  {
    title: "전달 실패·재시도",
    rule: "실패한 전달을 표시하고, 재시도에 성공하면 실패 수가 줄어든다",
    run: async () => {
      const { repo, photos } = await setup();
      const flaky = (ph: string) => {
        if (ph.endsWith("4444")) throw new Error("모의 실패");
      };
      const r = await publish(repo, photos, { className: "해님반", title: "공지", body: "내용", sender: flaky });
      const f1 = (await status(repo, r.noticeId)).failed;
      const retried = await retryFailed(repo, r.noticeId, () => {});
      const f2 = (await status(repo, r.noticeId)).failed;
      return {
        passed: r.sent === 2 && f1 === 1 && retried === 1 && f2 === 0,
        evidence: [`첫 발송: 성공 ${r.sent}, 실패 ${r.failed}`, `재시도 성공 ${retried}건 → 실패 ${f1} → ${f2}`],
      };
    },
  },
  {
    title: "입력 검증",
    rule: "제목·내용 필수, 본문 2,000자, 없는 반, 전화번호 형식, 중복 보호자, 빈 반을 막는다",
    run: async () => {
      const { repo, photos } = await setup();
      await addClass(repo, "빈반");
      const r = [
        ["빈 제목", await blocked(publish(repo, photos, { className: "해님반", title: " ", body: "b" }), /제목과 내용/)],
        ["본문 2,001자", await blocked(publish(repo, photos, { className: "해님반", title: "t", body: "가".repeat(2001) }), /2000/)],
        ["없는 반", await blocked(publish(repo, photos, { className: "달님반", title: "t", body: "b" }), /없는 반/)],
        ["전화번호 123", await blocked(addGuardian(repo, "해님반", "x", "y", "123"), /전화번호/)],
        ["중복 보호자", await blocked(addGuardian(repo, "해님반", "김하늘", "김엄마", "01011112222"), /이미 등록/)],
        ["보호자 없는 반", await blocked(publish(repo, photos, { className: "빈반", title: "t", body: "b" }), /보호자가 없/)],
      ] as const;
      return { passed: r.every(([, [ok]]) => ok), evidence: r.map(([k, [, msg]]) => `${k}: ${msg}`) };
    },
  },
  {
    title: "보호자 CSV 가져오기",
    rule: "CSV(반,아이,보호자,전화,사진동의)를 행별로 검증해 등록한다(CLI import-guardians와 같은 처리)",
    run: async () => {
      const repo = new MemoryRepo();
      const r = await importGuardiansCsv(repo, FAKE_CSV + "해님반,오류,가짜,123,Y\n");
      return {
        passed: r.added === 3 && r.skipped.length === 1,
        evidence: [`등록 ${r.added}명`, ...r.skipped.map((s) => `건너뜀 ${s.line}행: ${s.reason}`)],
      };
    },
  },
];

export async function runSelfCheck(): Promise<{ results: CheckResult[]; ms: number }> {
  const started = performance.now();
  const out: CheckResult[] = [];
  for (const [i, c] of CHECKS.entries()) {
    try {
      const r = await c.run();
      out.push({ no: i + 1, title: c.title, rule: c.rule, ...r });
    } catch (e) {
      out.push({ no: i + 1, title: c.title, rule: c.rule, passed: false, evidence: [`오류: ${(e as Error).message}`] });
    }
  }
  return { results: out, ms: Math.round(performance.now() - started) };
}
