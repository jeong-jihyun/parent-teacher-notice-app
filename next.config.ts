import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // 데모 사진 원본을 서버 함수에 포함(데모 데이터 생성용)
  outputFileTracingIncludes: { "/**": ["./src/lib/seed/**"] },
  experimental: {
    // 사진은 브라우저에서 1600px로 줄여 보내므로 3장이 이 안에 들어온다(Vercel 요청 한도 4.5MB).
    serverActions: { bodySizeLimit: "4mb" },
  },
};

export default nextConfig;
