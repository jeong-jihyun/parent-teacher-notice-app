import { cookies } from "next/headers";

export type Role = "parent" | "teacher";

/** 로그인 연결 전 데모: 보호자/선생님 화면 전환(쿠키). 로그인 단계에서 실제 계정 역할로 바뀐다. */
export async function getRole(): Promise<Role> {
  const v = (await cookies()).get("demo_role")?.value;
  return v === "teacher" ? "teacher" : "parent";
}
