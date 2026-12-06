import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // 로컬 시험 DB(PGlite)는 묶지 않고 그대로 불러온다
  serverExternalPackages: ["@electric-sql/pglite"],
  experimental: {
    // 사진은 브라우저에서 1600px로 줄여 보내므로 3장이 이 안에 들어온다(Vercel 요청 한도 4.5MB).
    serverActions: { bodySizeLimit: "4mb" },
  },
};

export default nextConfig;
