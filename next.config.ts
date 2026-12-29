import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /** Vercel 서버리스에서 진도 엑셀 API가 public/logo.png 를 읽도록 번들에 포함 */
  outputFileTracingIncludes: {
    "/api/admin/progress-export": ["./public/logo.png"],
    "/api/teacher/progress-export": ["./public/logo.png"],
  },
};

export default nextConfig;
