/**
 * @file next.config.ts
 * @description Production-ready Next.js configuration with standalone output (CSP and security headers live in src/proxy.ts).
 */
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: 'standalone',

  experimental: {
    agentUpgrade: 'security',
  },

  images: {
    remotePatterns: [],
  },
};

export default withNextIntl(nextConfig);
