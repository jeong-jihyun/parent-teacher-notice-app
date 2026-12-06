import { NoticeError } from "./errors";
import type { Repo } from "./repo";
import type { ClassRow, GuardianRow } from "./types";

export async function addClass(repo: Repo, name: string): Promise<ClassRow> {
  const n = name.trim();
  if (!n) throw new NoticeError("VALIDATION_ERROR", "반 이름이 비었습니다");
  return repo.addClass(n);
}

export async function classByName(repo: Repo, name: string): Promise<ClassRow> {
  const c = await repo.findClassByName(name.trim());
  if (!c) throw new NoticeError("CLASS_OR_NOTICE_NOT_FOUND", `없는 반입니다: ${name}`);
  return c;
}

export function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 9 || digits.length > 11) {
    throw new NoticeError("VALIDATION_ERROR", `전화번호 형식이 이상합니다: ${phone}`);
  }
  return digits;
}

export async function addGuardian(
  repo: Repo,
  className: string,
  child: string,
  name: string,
  phone: string,
  photoOk = false,
): Promise<GuardianRow> {
  const digits = normalizePhone(phone);
  const c = await classByName(repo, className);
  const kid = child.trim();
  if (!kid) throw new NoticeError("VALIDATION_ERROR", "아이 이름이 비었습니다");
  if (await repo.findGuardian(c.id, kid, digits)) throw new NoticeError("CONFLICT", "이미 등록된 보호자입니다");
  return repo.insertGuardian({ classId: c.id, child: kid, name: name.trim(), phone: digits, photoOk, active: true });
}

/** 간단한 CSV 파서(따옴표·쉼표 포함 칸 지원). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  const s = text.replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) {
      if (ch === '"' && s[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && s[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

export type ImportResult = { added: number; skipped: { line: number; reason: string }[] };

/** CSV: 반,아이,보호자,전화,사진동의(Y/N). 첫 줄이 '반'으로 시작하면 머리글로 보고 건너뛴다. 행별로 검증·등록한다. */
export async function importGuardiansCsv(repo: Repo, text: string): Promise<ImportResult> {
  const res: ImportResult = { added: 0, skipped: [] };
  const rows = parseCsv(text);
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const line = i + 1;
    if (i === 0 && r[0]?.trim() === "반") continue;
    if (r.length < 5) { res.skipped.push({ line, reason: "칸이 부족합니다" }); continue; }
    try {
      await addClass(repo, r[0]);
      await addGuardian(repo, r[0], r[1], r[2], r[3], r[4].trim().toUpperCase() === "Y");
      res.added++;
    } catch (e) {
      if (e instanceof NoticeError) res.skipped.push({ line, reason: e.message });
      else throw e;
    }
  }
  return res;
}
