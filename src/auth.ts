import NextAuth, { type NextAuthConfig } from "next-auth";
import type { Provider } from "next-auth/providers";
import Google from "next-auth/providers/google";
import Kakao from "next-auth/providers/kakao";
import Naver from "next-auth/providers/naver";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";

/** 키가 들어 있는 SNS만 켠다. 키가 없으면 로그인 화면에서 버튼이 빠진다. */
export function enabledProviders(): { id: string; name: string }[] {
  const list: { id: string; name: string }[] = [];
  if (process.env.AUTH_KAKAO_ID) list.push({ id: "kakao", name: "카카오" });
  if (process.env.AUTH_NAVER_ID) list.push({ id: "naver", name: "네이버" });
  if (process.env.AUTH_GOOGLE_ID) list.push({ id: "google", name: "구글" });
  return list;
}

function providers(): Provider[] {
  const p: Provider[] = [];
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
    session: { strategy: "database" },
    pages: { signIn: "/login" },
    trustHost: true,
    callbacks: {
      session({ session, user }) {
        session.user.id = user.id;
        return session;
      },
    },
    events: {
      /** 첫 로그인 계정을 운영자로 지정한다(운영자가 아직 없을 때만). */
      async createUser({ user }) {
        if (!user.id) return;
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
