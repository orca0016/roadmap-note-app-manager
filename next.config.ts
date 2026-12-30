import type { NextConfig } from "next";

// `npm run build:web` sets CAPACITOR_BUILD=1 -> fully static export (out/) that
// Capacitor bundles into the APK. The normal `next build` keeps working for previews.
const isCapacitor = process.env.CAPACITOR_BUILD === "1";

const nextConfig: NextConfig = {
  ...(isCapacitor ? { output: "export" as const } : {}),
  images: { unoptimized: true },
  trailingSlash: true,
  reactStrictMode: true,
};

export default nextConfig;
