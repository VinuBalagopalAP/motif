import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  logging: {
    fetches: {
      fullUrl: false,
      // Suppress /api/log from the dev access log to reduce noise
      hmrRefreshes: false,
    },
  },
  experimental: {
    // Suppress access log entries for the browser-log-forwarding endpoint
    serverActions: {
      bodySizeLimit: '2mb',
    },
  },
};

export default nextConfig;
