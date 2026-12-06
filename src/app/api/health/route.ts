import { CURRENT_STAGE } from "@/lib/stages";

export async function GET() {
  return Response.json({
    ok: true,
    stage: CURRENT_STAGE,
    commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local",
    time: new Date().toISOString(),
  });
}
