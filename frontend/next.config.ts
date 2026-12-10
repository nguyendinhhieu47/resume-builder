/**
 * @file next.config.ts
 * @description Production-ready Next.js configuration with environment-aware CSP and standalone output.
 */
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const isDev = process.env.NODE_ENV !== 'production';

function resolveApiOrigin(): string {
  const raw = process.env.NEXT_PUBLIC_API_URL;
  if (!raw) return '';
  try {
    return new URL(raw).origin;
  } catch {
    return '';
  }
}

const scriptSrc = [
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
  isDev ? "'unsafe-eval'" : '',
]
  .filter(Boolean)
  .join(' ');

const connectSrc = [
  "connect-src 'self' blob: data:",
  resolveApiOrigin(),
  isDev ? 'http://localhost:8080 ws://localhost:3000' : '',
]
  .filter(Boolean)
  .join(' ');

const CSP_DIRECTIVES = [
  "default-src 'self'",
  scriptSrc,
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  connectSrc,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: 'standalone',

  experimental: {
    agentUpgrade: 'security',
  },

  headers: async () => [
    {
      source: '/(.*)',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Content-Security-Policy', value: CSP_DIRECTIVES },
        { key: 'X-DNS-Prefetch-Control', value: 'on' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
        { key: 'X-Permitted-Cross-Domain-Policies', value: 'none' },
        ...(process.env.COOKIE_SECURE === 'true'
          ? [
              {
                key: 'Strict-Transport-Security',
                value: 'max-age=31536000; includeSubDomains',
              },
            ]
          : []),
      ],
    },
  ],

  images: {
    remotePatterns: [],
  },
};

export default withNextIntl(nextConfig);
