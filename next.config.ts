import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Lint and type-check are their own CI steps (`npm run lint`, `npm run typecheck`),
  // so the production build does not need to repeat them.
  eslint: { ignoreDuringBuilds: true },
};

export default nextConfig;
