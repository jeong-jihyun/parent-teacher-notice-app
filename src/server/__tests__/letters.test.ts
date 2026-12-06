import { beforeEach, describe, expect, it } from "vitest";
import sharp from "sharp";
import type { Db } from "@/db";
import { MemoryPhotoStore } from "@/engine";
import * as o from "../orgs";
import { createLetter, deleteLetter, letterResults, listLetters, resultsCsv, submitReply, type LetterScope } from "../letters";
import { addUser, makeDb } from "./testdb";

let db: Db, store: MemoryPhotoStore, org: number, a: number, b: number, kidA: number, kidB: number;
let admin: LetterScope, parentA: LetterScope & { childId: number | null }, parentB: LetterScope & { childId: number | null };
const sig = async (blank = false) =>
  "data:image/png;base64," +
  (await sharp({ create: { width: 300, height: 120, channels: 4, background: { r: 0, g: 0, b: 0, alpha: blank ? 0 : 1 } } }).png().toBuffer()).toString("base64");
const QS = [
  { type: "agree", label: "체험학습 참가에 동의합니다" },
  { type: "choice", label: "도시락", options: ["준비함", "준비 안 함"] },
  { type: "multi", label: "알레르기", options: ["우유", "땅콩", "없음"], required: false },
  { type: "text", label: "전할 말", required: false },
];

beforeEach(async () => {
  db = await makeDb();
  store = new MemoryPhotoStore();
  for (const u of ["op", "owner", "pa", "pb"]) await addUser(db, u, u === "op");
  org = await o.applyOrg(db, "owner", "가짜어린이집", "daycare");
  await o.decideOrg(db, "op", org, true);
  a = await o.createClass(db, "owner", org, "햇살반");
  b = await o.createClass(db, "owner", org, "달님반");
  kidA = await o.addChild(db, "owner", org, a, "가짜아이A");
  kidB = await o.addChild(db, "owner", org, b, "가짜아이B");
  await o.redeemInvite(db, "pa", await o.createInvite(db, "owner", org, "guardian", kidA), "");
  await o.redeemInvite(db, "pb", await o.createInvite(db, "owner", org, "guardian", kidB), "");
  admin = { orgId: org, userId: "owner", isAdmin: true, writable: [a, b], classes: [a, b], staff: true };
  parentA = { orgId: org, userId: "pa", isAdmin: false, writable: [], classes: [a], staff: false, childId: kidA };
  parentB = { orgId: org, userId: "pb", isAdmin: false, writable: [], classes: [b], staff: false, childId: kidB };
});

describe("가정통신문", () => {
  it("받는 반 보호자만 보고, 답·서명을 내면 결과와 CSV에 나온다", async () => {
    const id = await createLetter(db, admin, { title: "체험학습 동의서", body: "엑스포 과학공원", classIds: [a], questions: QS, needSignature: true, deadline: "2099-12-31" });
    expect((await listLetters(db, parentA)).map((l) => l.id)).toEqual([id]);
    expect(await listLetters(db, parentB)).toEqual([]);
    await expect(submitReply(db, store, parentA, id, { childId: kidA, answers: { q1: true, q2: "준비함" }, signature: await sig(true), signedName: "엄마" })).rejects.toThrow("서명을 해 주세요");
    await expect(submitReply(db, store, parentA, id, { childId: kidA, answers: { q2: "준비함" }, signature: await sig(), signedName: "엄마" })).rejects.toThrow("동의해 주셔야");
    await expect(submitReply(db, store, parentA, id, { childId: kidA, answers: { q1: true, q2: "기타" }, signature: await sig(), signedName: "엄마" })).rejects.toThrow("보기에 없는");
    await submitReply(db, store, parentA, id, { childId: kidA, answers: { q1: true, q2: "준비함", q3: ["우유"], q4: "=SUM(A1)" }, signature: await sig(), signedName: "엄마" });
    await expect(submitReply(db, store, parentB, id, { childId: kidB, answers: { q1: true, q2: "준비함" }, signature: await sig(), signedName: "아빠" })).rejects.toThrow();
    const res = await letterResults(db, admin, id);
    expect(res.rows.map((r) => [r.name, !!r.reply])).toEqual([["가짜아이A", true]]);
    expect(res.counts.q2).toEqual({ 준비함: 1, "준비 안 함": 0 });
    expect(store.files.size).toBe(1);
    const csv = resultsCsv(res, () => "햇살반");
    expect(csv).toContain('"\'=SUM(A1)"'); // 수식으로 실행되지 않게
    await deleteLetter(db, store, admin, id);
    expect(store.files.size).toBe(0);
  });
  it("마감이 지나면 회신할 수 없고, 다시 내면 덮어쓴다", async () => {
    const id = await createLetter(db, admin, { title: "설문", body: "내용", classIds: [a], questions: [{ type: "choice", label: "참석", options: ["예", "아니오"] }], needSignature: false, deadline: "2099-01-01" });
    await submitReply(db, store, parentA, id, { childId: kidA, answers: { q1: "예" } }, "2098-12-31");
    await submitReply(db, store, parentA, id, { childId: kidA, answers: { q1: "아니오" } }, "2099-01-01");
    expect((await letterResults(db, admin, id)).counts.q1).toEqual({ 예: 0, 아니오: 1 });
    await expect(submitReply(db, store, parentA, id, { childId: kidA, answers: { q1: "예" } }, "2099-01-02")).rejects.toThrow("마감");
  });
  it("보기 없는 선택 질문·지난 마감일·담당 아닌 반은 막는다", async () => {
    const t: LetterScope = { ...admin, isAdmin: false, writable: [a] };
    await expect(createLetter(db, t, { title: "x", body: "y", classIds: [b], questions: [], needSignature: false, deadline: "2099-01-01" })).rejects.toThrow("보낼 수 없는 반");
    await expect(createLetter(db, admin, { title: "x", body: "y", classIds: [a], questions: [{ type: "choice", label: "q", options: ["하나"] }], needSignature: false, deadline: "2099-01-01" })).rejects.toThrow("2~10개");
    await expect(createLetter(db, admin, { title: "x", body: "y", classIds: [a], questions: [], needSignature: false, deadline: "2000-01-01" })).rejects.toThrow("마감일");
  });
});
