import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // 로컬 시험 DB(PGlite)는 묶지 않고 그대로 불러온다
  serverExternalPackages: ["@electric-sql/pglite"],
  // 보안 헤더: 다른 사이트에 끼워 넣기 막기, 형식 추측 막기, 주소 노출 줄이기, 카메라·위치 권한 막기
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "geolocation=(), microphone=(), payment=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
    ];
  },
  experimental: {
    // 사진은 브라우저에서 1600px로 줄여 보내므로 3장이 이 안에 들어온다(Vercel 요청 한도 4.5MB).
    serverActions: { bodySizeLimit: "4mb" },
  },
};

export default nextConfig;
