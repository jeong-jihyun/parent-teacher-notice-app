export async function GET() {
  return Response.json({ ok: true, commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local", time: new Date().toISOString() });
}
