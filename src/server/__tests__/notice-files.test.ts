import { describe, expect, it } from "vitest";
import { checkUploadedFiles } from "../notice-files";

const exists = async (k: string) => (k.includes("missing") ? null : { size: k.includes("big") ? 30 * 1024 * 1024 : 1234 });

describe("첨부파일 확인", () => {
  it("저장소에 실제로 있는 문서만, 크기는 저장소 값으로 받는다", async () => {
    const out = await checkUploadedFiles(JSON.stringify([{ key: "files/안내문-abc.pdf", name: "안내문.pdf", size: 1 }]), exists);
    expect(out).toEqual([{ key: "files/안내문-abc.pdf", name: "안내문.pdf", size: 1234, type: "application/pdf" }]);
  });
  it("사진·실행 파일·다른 경로·없는 파일·큰 파일·6개 이상은 막는다", async () => {
    for (const bad of [
      [{ key: "files/a.jpg", name: "a.jpg" }],
      [{ key: "files/a.exe", name: "a.exe" }],
      [{ key: "notices/a.pdf", name: "a.pdf" }],
      [{ key: "files/../x.pdf", name: "x.pdf" }],
      [{ key: "files/missing.pdf", name: "m.pdf" }],
      [{ key: "files/big.pdf", name: "b.pdf" }],
      Array.from({ length: 6 }, (_, i) => ({ key: `files/${i}.pdf`, name: `${i}.pdf` })),
    ]) {
      await expect(checkUploadedFiles(JSON.stringify(bad), exists)).rejects.toThrow();
    }
  });
});
