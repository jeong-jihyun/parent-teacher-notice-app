import { expect, it } from "vitest";
import { runSelfCheck } from "@/engine/selfcheck";

it("엔진 점검 화면의 규칙 8가지가 모두 통과한다", async () => {
  const { results: r } = await runSelfCheck();
  expect(r).toHaveLength(8);
  expect(r.filter((c) => !c.passed)).toEqual([]);
});
