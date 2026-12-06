import { requireViewer } from "@/server/viewer";

export type Role = "parent" | "teacher";

/** 화면 모드: 보호자 화면 / 교직원(관리자·선생님) 화면 */
export async function getRole(): Promise<Role> {
  const v = await requireViewer();
  return v.ctx.kind === "guardian" ? "parent" : "teacher";
}
