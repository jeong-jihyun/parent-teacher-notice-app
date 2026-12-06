/**
 * 개발용 명령줄 도구(기존 Python CLI 이식). 실제 문자·푸시는 보내지 않는다.
 *   npm run cli -- --db n.json import-guardians sample/guardians.csv
 *   npm run cli -- --db n.json publish 해님반 --title "소풍 안내" --body "금요일 소풍입니다" --photo sample/photo1.jpg --kids 김하늘,박구름
 *   npm run cli -- --db n.json status 1
 * 데이터는 --db JSON 파일에, 정제된 사진은 --out 폴더에 저장한다.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { MemoryRepo, type PhotoStore } from "@/engine/repo";
import { NoticeError } from "@/engine/errors";
import { importGuardiansCsv } from "@/engine/guardians";
import { publish, status } from "@/engine/notify";

class FileRepo extends MemoryRepo {
  constructor(private file: string) {
    super(existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : undefined);
  }
  save() {
    writeFileSync(this.file, JSON.stringify(this.snapshot()), "utf8");
  }
}

class DirPhotoStore implements PhotoStore {
  constructor(private dir: string) {}
  async put(base: string, format: "jpeg" | "png", data: Uint8Array) {
    mkdirSync(this.dir, { recursive: true });
    const ext = format === "jpeg" ? "jpg" : "png";
    let file = path.join(this.dir, `${base}.${ext}`);
    for (let i = 2; existsSync(file); i++) file = path.join(this.dir, `${base}-${i}.${ext}`);
    writeFileSync(file, data);
    return file;
  }
  async get(key: string) {
    return existsSync(key) ? new Uint8Array(readFileSync(key)) : null;
  }
  async delete(key: string) {
    const { rmSync } = await import("node:fs");
    rmSync(key, { force: true });
  }
}

export async function main(argv: string[], out: (line: string) => void = console.log): Promise<number> {
  let args;
  try {
    args = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        db: { type: "string", default: "notices.json" },
        title: { type: "string" },
        body: { type: "string" },
        photo: { type: "string", multiple: true, default: [] },
        kids: { type: "string", default: "" },
        out: { type: "string", default: "photos_clean" },
      },
    });
  } catch (e) {
    out(`[오류] ${(e as Error).message}`);
    return 2;
  }
  const { values: v, positionals: [cmd, arg] } = args;
  const repo = new FileRepo(v.db!);
  try {
    if (cmd === "import-guardians" && arg) {
      const r = await importGuardiansCsv(repo, readFileSync(arg, "utf8"));
      for (const s of r.skipped) out(`[건너뜀] ${s.line}행: ${s.reason}`);
      out(`[완료] 보호자 ${r.added}명 등록`);
    } else if (cmd === "publish" && arg) {
      if (!v.title || !v.body) throw new NoticeError("VALIDATION_ERROR", "--title과 --body가 필요합니다");
      const r = await publish(repo, new DirPhotoStore(v.out!), {
        className: arg,
        title: v.title,
        body: v.body,
        photos: v.photo!.map((p) => ({ name: path.basename(p), data: new Uint8Array(readFileSync(p)) })),
        kidsInPhotos: v.kids!.split(","),
        sender: null,
      });
      out(`[완료] 알림장 #${r.noticeId} 등록, 보호자 ${r.guardians}명 전달 기록 생성 (실제 발송은 하지 않음)`);
    } else if (cmd === "status" && arg) {
      const r = await status(repo, Number(arg));
      out(`읽음 ${r.read}/${r.total}, 전달 실패 ${r.failed}, 아직 안 읽음: ${r.unread.join(", ") || "없음"}`);
    } else {
      out("사용법: --db 파일 import-guardians <csv> | publish <반> --title .. --body .. [--photo 파일 --kids 이름,이름] | status <번호>");
      return 2;
    }
    repo.save();
    return 0;
  } catch (e) {
    if (e instanceof NoticeError || (e as NodeJS.ErrnoException).code === "ENOENT") {
      out(`[오류] ${(e as Error).message}`);
      return 2;
    }
    throw e;
  }
}
