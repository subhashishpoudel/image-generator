import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // lets the dev server accept your tunnel
  allowedDevOrigins: ["*.trycloudflare.com"],
  // forwards /py/... to the Python API on your PC
  async rewrites() {
    return [{ source: "/py/:path*", destination: "http://127.0.0.1:8000/:path*" }];
  },
};

export default nextConfig;
