/**
 * 기존 Python 테스트(tests/test_all.py) 8개를 같은 의미로 옮긴 회귀 테스트.
 * 이름·전화번호는 모두 가짜.
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { beforeEach, describe, expect, it } from "vitest";
import { main } from "@/cli/main";
import {
  addClass,
  addGuardian,
  cleanPhoto,
  MemoryPhotoStore,
  MemoryRepo,
  NoticeError,
  openByToken,
  publish,
  retryFailed,
  status,
} from "@/engine";

const SAMPLE = path.resolve(__dirname, "../../../sample");

async function setup() {
  const repo = new MemoryRepo();
  const photos = new MemoryPhotoStore();
  await addClass(repo, "해님반");
  await addGuardian(repo, "해님반", "김하늘", "김엄마", "010-1111-2222", true);
  await addGuardian(repo, "해님반", "이바다", "이아빠", "010-3333-4444", false);
  await addGuardian(repo, "해님반", "박구름", "박엄마", "010-5555-6666", true);
  return { repo, photos };
}

/** 2000×1000 JPEG에 기기명·GPS EXIF를 넣는다. */
async function exifPhoto(): Promise<Uint8Array> {
  const buf = await sharp({ create: { width: 2000, height: 1000, channels: 3, background: { r: 10, g: 20, b: 30 } } })
    .jpeg()
    .withExif({ IFD0: { Make: "SecretPhone" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "37/1 30/1 0/1" } })
    .toBuffer();
  return new Uint8Array(buf);
}

async function rejects(p: Promise<unknown>, pattern: RegExp) {
  await expect(p).rejects.toBeInstanceOf(NoticeError);
  await expect(p).rejects.toThrow(pattern);
}

let ctx: Awaited<ReturnType<typeof setup>>;
beforeEach(async () => {
  ctx = await setup();
});

describe("기존 엔진 회귀 테스트 (Python 8개 이식)", () => {
  it("1. 사진 메타데이터(EXIF)를 지우고 긴 변을 1280px로 줄인다", async () => {
    const src = await exifPhoto();
    const before = await sharp(src).metadata();
    expect(before.exif?.toString("latin1")).toContain("SecretPhone");
    const out = await cleanPhoto("a.jpg", src);
    const after = await sharp(out.data).metadata();
    expect(after.exif).toBeUndefined();
    expect(Math.max(after.width!, after.height!)).toBe(1280);
  });

  it("2. 잘못된 사진 파일을 거부한다(손상·GIF·용량 초과)", async () => {
    await rejects(cleanPhoto("x.jpg", new TextEncoder().encode("not an image")), /읽을 수 없/);
    const gif = new Uint8Array(await sharp({ create: { width: 5, height: 5, channels: 3, background: "#000" } }).gif().toBuffer());
    await rejects(cleanPhoto("g.gif", gif), /JPEG·PNG/);
    await rejects(cleanPhoto("big.jpg", new Uint8Array(8 * 1024 * 1024 + 1)), /8MB/);
  });

  it("3. 보호자 전원에게 서로 다른 개인 링크로 보낸다", async () => {
    const sent: [string, string][] = [];
    const r = await publish(ctx.repo, ctx.photos, {
      className: "해님반",
      title: "소풍 안내",
      body: "금요일 소풍입니다",
      sender: (ph, msg) => void sent.push([ph, msg]),
    });
    expect(r.sent).toBe(3);
    expect(new Set(sent.map(([, m]) => m.split("/n/")[1])).size).toBe(3);
    expect(sent[0][0]).toBe("01011112222");
  });

  it("4. 사진 동의가 없거나 아이 이름이 없으면 막고, 아무것도 저장하지 않는다", async () => {
    const p = await exifPhoto();
    const base = { className: "해님반", title: "t", body: "b", photos: [{ name: "a.jpg", data: p }] };
    await rejects(publish(ctx.repo, ctx.photos, { ...base, kidsInPhotos: ["김하늘", "이바다"] }), /동의가 없는 아이가 있어.*이바다/);
    await rejects(publish(ctx.repo, ctx.photos, { ...base, kidsInPhotos: [] }), /아이 이름을 알려/);
    await rejects(publish(ctx.repo, ctx.photos, { ...base, kidsInPhotos: ["최없음"] }), /반에 없는/);
    expect(await ctx.repo.countNotices()).toBe(0);
    expect(ctx.photos.files.size).toBe(0);

    const r = await publish(ctx.repo, ctx.photos, { ...base, kidsInPhotos: ["김하늘", "박구름"] });
    const saved = await ctx.photos.get(r.photos[0].key);
    expect((await sharp(saved!).metadata()).exif).toBeUndefined();
  });

  it("5. 처음 연 시각만 읽음으로 기록하고 현황을 집계한다", async () => {
    const r = await publish(ctx.repo, ctx.photos, { className: "해님반", title: "공지", body: "내용" });
    const [first] = await ctx.repo.deliveriesForNotice(r.noticeId);
    const v = await openByToken(ctx.repo, first.token, new Date("2026-10-24T09:00:00Z"));
    expect(v.title).toBe("공지");
    await openByToken(ctx.repo, first.token, new Date("2026-10-25T09:00:00Z")); // 두 번째 열기는 시각을 바꾸지 않음
    expect((await ctx.repo.deliveryByToken(first.token))!.readAt!.startsWith("2026-10-24")).toBe(true);
    const st = await status(ctx.repo, r.noticeId);
    expect(st).toMatchObject({ read: 1, total: 3 });
    expect(st.unread).toHaveLength(2);
    await rejects(openByToken(ctx.repo, "bad"), /잘못된 링크/);
  });

  it("6. 전달 실패를 표시하고 재시도하면 실패가 줄어든다", async () => {
    const flaky = (ph: string) => {
      if (ph.endsWith("4444")) throw new Error("fail");
    };
    const r = await publish(ctx.repo, ctx.photos, { className: "해님반", title: "공지", body: "내용", sender: flaky });
    expect(r).toMatchObject({ sent: 2, failed: 1 });
    expect((await status(ctx.repo, r.noticeId)).failed).toBe(1);
    expect(await retryFailed(ctx.repo, r.noticeId, () => {})).toBe(1);
    expect((await status(ctx.repo, r.noticeId)).failed).toBe(0);
  });

  it("7. 입력을 검증한다", async () => {
    const { repo, photos } = ctx;
    await rejects(publish(repo, photos, { className: "해님반", title: " ", body: "b" }), /제목과 내용/);
    await rejects(publish(repo, photos, { className: "해님반", title: "t", body: "가".repeat(2001) }), /2000/);
    await rejects(publish(repo, photos, { className: "달님반", title: "t", body: "b" }), /없는 반/);
    await rejects(addGuardian(repo, "해님반", "x", "y", "123"), /전화번호/);
    await rejects(addGuardian(repo, "해님반", "김하늘", "김엄마", "01011112222"), /이미 등록/);
    await addClass(repo, "빈반");
    await rejects(publish(repo, photos, { className: "빈반", title: "t", body: "b" }), /보호자가 없/);
  });

  it("8. 명령줄 도구(CLI)", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "notice-"));
    const db = path.join(dir, "c.json");
    const outDir = path.join(dir, "o");
    const log: string[] = [];
    const run = (...a: string[]) => main(["--db", db, ...a], (l) => log.push(l));
    const photo = path.join(SAMPLE, "photo1.jpg");

    expect(await run("import-guardians", path.join(SAMPLE, "guardians.csv"))).toBe(0);
    expect(log.join("\n")).toContain("3명");
    expect(await run("publish", "해님반", "--title", "안내", "--body", "내용", "--photo", photo, "--kids", "이바다", "--out", outDir)).toBe(2);
    expect(await run("publish", "해님반", "--title", "안내", "--body", "내용", "--photo", photo, "--kids", "김하늘,박구름", "--out", outDir)).toBe(0);
    log.length = 0;
    expect(await run("status", "1")).toBe(0);
    expect(log.join("\n")).toContain("읽음 0/3");
  });
});
