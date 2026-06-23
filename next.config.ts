import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // API-only deployment — no static pages needed
  output: 'standalone',
};

export default nextConfig;
