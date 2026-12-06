import NextAuth, { type NextAuthConfig } from "next-auth";
import type { Provider } from "next-auth/providers";
import Google from "next-auth/providers/google";
import Kakao from "next-auth/providers/kakao";
import Naver from "next-auth/providers/naver";
import Credentials from "next-auth/providers/credentials";
import { loginWithPassword } from "@/server/password";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { claimEmailInvites, operatorEmails, syncOperator } from "@/server/orgs";

/** 키가 들어 있는 SNS만 켠다. 키가 없으면 로그인 화면에서 버튼이 빠진다. */
export function enabledProviders(): { id: string; name: string }[] {
  const list: { id: string; name: string }[] = [];
  if (process.env.AUTH_KAKAO_ID) list.push({ id: "kakao", name: "카카오" });
  if (process.env.AUTH_NAVER_ID) list.push({ id: "naver", name: "네이버" });
  if (process.env.AUTH_GOOGLE_ID) list.push({ id: "google", name: "구글" });
  return list;
}

function providers(): Provider[] {
  const p: Provider[] = [
    // 메일+비밀번호(가입은 /signup에서 메일 인증번호로)
    Credentials({
      id: "password",
      name: "메일",
      credentials: { email: {}, password: {} },
      authorize: async (c) => loginWithPassword(getDb(), String(c?.email ?? ""), String(c?.password ?? "")),
    }),
  ];
  if (process.env.AUTH_KAKAO_ID) p.push(Kakao);
  if (process.env.AUTH_NAVER_ID) p.push(Naver);
  if (process.env.AUTH_GOOGLE_ID) p.push(Google);
  return p;
}

export const { handlers, auth, signIn, signOut } = NextAuth((): NextAuthConfig => {
  const db = getDb();
  return {
    adapter: DrizzleAdapter(db, {
      usersTable: schema.users,
      accountsTable: schema.accounts,
      sessionsTable: schema.sessions,
      verificationTokensTable: schema.verificationTokens,
    }),
    providers: providers(),
    // 비밀번호 로그인(Credentials)은 토큰 세션만 지원하므로 토큰 세션을 쓴다(계정 정보는 그대로 DB에 저장).
    session: { strategy: "jwt", maxAge: 30 * 24 * 3600 },
    pages: { signIn: "/login" },
    trustHost: true,
    callbacks: {
      jwt({ token, user }) {
        if (user?.id) token.sub = user.id;
        return token;
      },
      session({ session, token }) {
        if (token.sub) session.user.id = token.sub;
        return session;
      },
    },
    events: {
      /** 로그인할 때: 최고관리자 이메일 목록과 맞추고, 이 이메일로 미리 등록된 자리(기관·선생님·보호자)를 연결한다. */
      async signIn({ user }) {
        if (!user.id) return;
        if (operatorEmails().length) await syncOperator(db, user.id, user.email);
        await claimEmailInvites(db, user.id, user.email);
      },
      /** 최고관리자 이메일이 설정되지 않았을 때만: 첫 로그인 계정을 운영자로 지정한다. */
      async createUser({ user }) {
        if (!user.id || operatorEmails().length) return;
        const existing = await db
          .select({ id: schema.users.id })
          .from(schema.users)
          .where(eq(schema.users.isOperator, true))
          .limit(1);
        if (existing.length === 0) {
          await db.update(schema.users).set({ isOperator: true }).where(eq(schema.users.id, user.id));
        }
      },
    },
  };
});
