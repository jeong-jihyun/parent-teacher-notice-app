/**
 * 가정통신문: 설문·회신·손가락 서명.
 * 쓰기: 관리자(모든 반)·선생님(담당 반). 회신: 받는 반 아이의 보호자, 마감일(한국 시간) 끝까지 고칠 수 있음.
 */
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import sharp from "sharp";
import type { Db } from "@/db";
import * as t from "@/db/schema";
import type { LetterAnswer, LetterQuestion } from "@/db/schema";
import type { PhotoStore } from "@/engine/repo";
import { RuleError, todayKst } from "./orgs";

export type LetterScope = { orgId: number; userId: string; isAdmin: boolean; writable: number[]; classes: number[]; staff: boolean };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function checkQuestions(qs: unknown): LetterQuestion[] {
  if (!Array.isArray(qs)) throw new RuleError("질문 정보를 읽을 수 없어요");
  if (qs.length > 20) throw new RuleError("질문은 20개까지 만들 수 있어요");
  return qs.map((raw, i) => {
    const q = raw as Partial<LetterQuestion>;
    const type = q.type;
    if (type !== "choice" && type !== "multi" && type !== "text" && type !== "agree") throw new RuleError(`${i + 1}번 질문 종류를 골라 주세요`);
    const label = String(q.label ?? "").trim().slice(0, 200);
    if (!label) throw new RuleError(`${i + 1}번 질문 내용을 적어 주세요`);
    const options = type === "choice" || type === "multi" ? (q.options ?? []).map((o) => String(o).trim().slice(0, 60)).filter(Boolean) : undefined;
    if (options && (options.length < 2 || options.length > 10)) throw new RuleError(`${i + 1}번 질문에 보기를 2~10개 넣어 주세요`);
    if (options && new Set(options).size !== options.length) throw new RuleError(`${i + 1}번 질문에 같은 보기가 있어요`);
    return { id: `q${i + 1}`, type, label, options, required: q.required !== false };
  });
}

export type LetterInput = { title: string; body: string; bodyHtml?: string | null; classIds: number[]; questions: unknown; needSignature: boolean; deadline: string; author?: string };

export async function createLetter(db: Db, s: LetterScope, input: LetterInput) {
  if (!s.staff) throw new RuleError("가정통신문은 선생님·관리자만 보낼 수 있어요");
  const title = input.title.trim();
  if (!title || title.length > 60) throw new RuleError("제목은 1~60자로 적어 주세요");
  const body = input.body.trim();
  if (!body || [...body].length > 3000) throw new RuleError("내용은 1~3,000자로 적어 주세요");
  const classIds = [...new Set(input.classIds)];
  if (!classIds.length) throw new RuleError("받을 반을 골라 주세요");
  for (const c of classIds) if (!s.writable.includes(c)) throw new RuleError("보낼 수 없는 반이 들어 있어요");
  if (!DATE_RE.test(input.deadline) || input.deadline < todayKst()) throw new RuleError("마감일을 오늘 이후로 골라 주세요");
  const questions = checkQuestions(input.questions);
  const [r] = await db
    .insert(t.letters)
    .values({ orgId: s.orgId, classIds, title, body, bodyHtml: input.bodyHtml ?? null, questions, needSignature: input.needSignature, deadline: input.deadline, author: input.author ?? null, createdBy: s.userId })
    .returning({ id: t.letters.id });
  return r.id;
}

/** 내가 볼 수 있는 통신문: 교직원은 볼 수 있는 반이 하나라도 들어간 것, 보호자는 아이 반이 들어간 것 */
export async function listLetters(db: Db, s: LetterScope) {
  const all = await db.select().from(t.letters).where(eq(t.letters.orgId, s.orgId)).orderBy(desc(t.letters.createdAt));
  return all.filter((l) => l.classIds.some((c) => s.classes.includes(c)));
}

export async function getLetter(db: Db, s: LetterScope, id: number) {
  const [l] = await db.select().from(t.letters).where(and(eq(t.letters.id, id), eq(t.letters.orgId, s.orgId)));
  if (!l || !l.classIds.some((c) => s.classes.includes(c))) return null;
  return l;
}

export const isClosed = (l: { deadline: string }, today = todayKst()) => today > l.deadline;

function checkAnswers(qs: LetterQuestion[], raw: Record<string, unknown>) {
  const out: Record<string, LetterAnswer> = {};
  for (const q of qs) {
    const v = raw[q.id];
    if (q.type === "choice") {
      const a = typeof v === "string" ? v : "";
      if (a && !q.options!.includes(a)) throw new RuleError(`"${q.label}"의 보기에 없는 답이에요`);
      if (!a && q.required) throw new RuleError(`"${q.label}"에 답해 주세요`);
      if (a) out[q.id] = a;
    } else if (q.type === "multi") {
      const a = Array.isArray(v) ? v.map(String) : [];
      if (a.some((x) => !q.options!.includes(x))) throw new RuleError(`"${q.label}"의 보기에 없는 답이에요`);
      if (!a.length && q.required) throw new RuleError(`"${q.label}"에 하나 이상 골라 주세요`);
      if (a.length) out[q.id] = [...new Set(a)];
    } else if (q.type === "text") {
      const a = typeof v === "string" ? v.trim().slice(0, 500) : "";
      if (!a && q.required) throw new RuleError(`"${q.label}"에 답을 적어 주세요`);
      if (a) out[q.id] = a;
    } else {
      const a = v === true || v === "1" || v === "yes";
      if (!a && q.required) throw new RuleError(`"${q.label}"에 동의해 주셔야 제출할 수 있어요`);
      out[q.id] = a;
    }
  }
  return out;
}

/** 서명 그림: PNG만, 다시 그려 메타데이터를 지우고 600px 안으로 줄인다. 빈 서명은 받지 않는다. */
export async function cleanSignature(dataUrl: string): Promise<Uint8Array> {
  const m = dataUrl.match(/^data:image\/png;base64,([A-Za-z0-9+/=]+)$/);
  if (!m) throw new RuleError("서명을 해 주세요");
  const buf = Buffer.from(m[1], "base64");
  if (buf.byteLength > 400_000) throw new RuleError("서명 그림이 너무 커요");
  const img = sharp(buf);
  const meta = await img.metadata().catch(() => null);
  if (!meta || meta.format !== "png") throw new RuleError("서명을 읽을 수 없어요");
  const stats = await sharp(buf).stats();
  const alpha = stats.channels[3];
  if (alpha && alpha.max === 0) throw new RuleError("서명을 해 주세요");
  return new Uint8Array(await sharp(buf).resize(600, 300, { fit: "inside", withoutEnlargement: true }).png().toBuffer());
}

export type ReplyInput = { childId: number; answers: Record<string, unknown>; signature?: string | null; signedName?: string };

export async function submitReply(db: Db, store: PhotoStore, s: LetterScope & { childId: number | null }, letterId: number, input: ReplyInput, today = todayKst()) {
  if (s.childId === null || s.childId !== input.childId) throw new RuleError("우리 아이에게 온 통신문에만 회신할 수 있어요");
  const l = await getLetter(db, s, letterId);
  if (!l) throw new RuleError("통신문을 찾을 수 없어요");
  if (isClosed(l, today)) throw new RuleError("마감이 지나 회신할 수 없어요");
  const [c] = await db.select().from(t.children).where(eq(t.children.id, input.childId));
  if (!c || c.guardianUserId !== s.userId || !l.classIds.includes(c.classId)) throw new RuleError("우리 아이에게 온 통신문에만 회신할 수 있어요");
  const answers = checkAnswers(l.questions, input.answers);
  let signatureKey: string | null = null;
  if (l.needSignature) {
    const name = input.signedName?.trim() ?? "";
    if (!name || name.length > 20) throw new RuleError("서명한 분 이름을 적어 주세요");
    const png = await cleanSignature(input.signature ?? "");
    signatureKey = await store.put(`sign-${letterId}-${input.childId}`, "png", png);
  }
  const [old] = await db.select().from(t.letterReplies).where(and(eq(t.letterReplies.letterId, letterId), eq(t.letterReplies.childId, input.childId)));
  const values = { answers, signatureKey, signedName: l.needSignature ? input.signedName!.trim() : null, userId: s.userId, submittedAt: new Date().toISOString() };
  if (old) await db.update(t.letterReplies).set(values).where(eq(t.letterReplies.id, old.id));
  else await db.insert(t.letterReplies).values({ letterId, childId: input.childId, ...values });
  if (old?.signatureKey && old.signatureKey !== signatureKey) await store.delete(old.signatureKey).catch(() => {});
}

export async function myReply(db: Db, letterId: number, childId: number) {
  const [r] = await db.select().from(t.letterReplies).where(and(eq(t.letterReplies.letterId, letterId), eq(t.letterReplies.childId, childId)));
  return r ?? null;
}

/** 결과(교직원): 받는 반 아이 전원과 회신, 보기별 개수 */
export async function letterResults(db: Db, s: LetterScope, letterId: number) {
  if (!s.staff) throw new RuleError("결과는 선생님·관리자만 볼 수 있어요");
  const l = await getLetter(db, s, letterId);
  if (!l) throw new RuleError("통신문을 찾을 수 없어요");
  const kids = await db
    .select({ id: t.children.id, name: t.children.name, classId: t.children.classId, guardianTitle: t.children.guardianTitle })
    .from(t.children)
    .where(and(eq(t.children.orgId, s.orgId), eq(t.children.active, true), inArray(t.children.classId, l.classIds)))
    .orderBy(asc(t.children.classId), asc(t.children.name));
  const replies = await db.select().from(t.letterReplies).where(eq(t.letterReplies.letterId, letterId));
  const byChild = new Map(replies.map((r) => [r.childId, r]));
  const counts: Record<string, Record<string, number>> = {};
  for (const q of l.questions) {
    if (q.type === "choice" || q.type === "multi") counts[q.id] = Object.fromEntries(q.options!.map((o) => [o, 0]));
    if (q.type === "agree") counts[q.id] = { 동의: 0, "동의 안 함": 0 };
  }
  for (const r of replies) {
    for (const q of l.questions) {
      const a = r.answers[q.id];
      if (q.type === "choice" && typeof a === "string") counts[q.id][a]++;
      if (q.type === "multi" && Array.isArray(a)) for (const x of a) counts[q.id][x]++;
      if (q.type === "agree") counts[q.id][a === true ? "동의" : "동의 안 함"]++;
    }
  }
  return { letter: l, rows: kids.map((k) => ({ ...k, reply: byChild.get(k.id) ?? null })), counts };
}

export async function deleteLetter(db: Db, store: PhotoStore, s: LetterScope, id: number) {
  const l = await getLetter(db, s, id);
  if (!l || !l.classIds.every((c) => s.writable.includes(c))) throw new RuleError("이 통신문은 지울 수 없어요");
  const reps = await db.select({ k: t.letterReplies.signatureKey }).from(t.letterReplies).where(eq(t.letterReplies.letterId, id));
  await db.delete(t.letters).where(eq(t.letters.id, id));
  await Promise.allSettled(reps.filter((r) => r.k).map((r) => store.delete(r.k!)));
}

/** 엑셀로 여는 CSV(쉼표·줄바꿈·따옴표를 안전하게, 수식 시작 문자는 막는다) */
export function resultsCsv(res: Awaited<ReturnType<typeof letterResults>>, className: (id: number) => string) {
  const cell = (v: unknown) => {
    let s = Array.isArray(v) ? v.join(", ") : v === true ? "동의" : v === false ? "동의 안 함" : String(v ?? "");
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const head = ["반", "아이", "회신", "서명한 분", "회신 시각", ...res.letter.questions.map((q) => q.label)];
  const lines = res.rows.map((r) => [className(r.classId), r.name, r.reply ? "회신" : "미회신", r.reply?.signedName ?? "", r.reply?.submittedAt ?? "", ...res.letter.questions.map((q) => r.reply?.answers[q.id] ?? "")]);
  return "﻿" + [head, ...lines].map((l) => l.map(cell).join(",")).join("\r\n");
}
