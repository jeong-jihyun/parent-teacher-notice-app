import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db";
import { getMembership } from "@/server/orgs";
import { getUser } from "@/server/viewer";

/** 로그인 직후 갈 곳: 최고관리자는 관리 페이지, 나머지는 앱 홈 */
export async function GET(req: NextRequest) {
  const u = await getUser();
  if (!u) return NextResponse.redirect(new URL("/login", req.url));
  const m = await getMembership(getDb(), u.id);
  return NextResponse.redirect(new URL(m.isOperator ? "/operator" : "/", req.url));
}
