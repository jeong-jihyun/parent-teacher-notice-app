import { describe, expect, it } from "vitest";
import { STAGES, progress } from "@/lib/stages";

describe("개발 단계 진행표", () => {
  it("10단계로 구성된다", () => {
    expect(STAGES).toHaveLength(10);
    expect(STAGES.map((s) => s.no)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });
  it("진행률을 계산한다", () => {
    expect(progress([{ no: 1, title: "a", state: "done", summary: "" }, { no: 2, title: "b", state: "review", summary: "" }])).toEqual({ done: 1, total: 2, percent: 50 });
  });
});
