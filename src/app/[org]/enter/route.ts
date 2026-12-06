import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db";
import { getMembership } from "@/server/orgs";
import { orgBySlug, pickContext } from "@/server/org-slug";
import { CTX_COOKIE, getUser } from "@/server/viewer";

/** 전용 입구로 로그인한 뒤: 그 기관 화면으로 바로 들어간다 */
export async function GET(req: NextRequest, ctx: RouteContext<"/[org]/enter">) {
  const { org: slug } = await ctx.params;
  const db = getDb();
  const org = await orgBySlug(db, slug);
  if (!org) return NextResponse.redirect(new URL("/", req.url));
  const u = await getUser();
  if (!u) return NextResponse.redirect(new URL(`/${org.slug}`, req.url));
  const m = await getMembership(db, u.id);
  const want = pickContext(m, org.id);
  if (!want) {
    const msg = m.isOperator ? "최고관리자 계정이에요. 이 기관은 관리 페이지에서 ‘관리하기’로 들어가세요." : `${org.name}에 연결된 계정이 아니에요. 기관에 등록한 메일 계정으로 로그인하거나, 받은 초대 코드를 넣어 주세요.`;
    return NextResponse.redirect(new URL(`/${org.slug}?err=${encodeURIComponent(msg)}`, req.url));
  }
  const res = NextResponse.redirect(new URL("/", req.url));
  res.cookies.set(CTX_COOKIE, want, { path: "/", sameSite: "lax", httpOnly: true, secure: req.nextUrl.protocol === "https:", maxAge: 60 * 60 * 24 * 180 });
  return res;
}
