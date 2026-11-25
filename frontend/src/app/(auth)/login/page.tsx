/**
 * @file page.tsx
 * @description Simple, clean Login page route segment in (auth) Route Group.
 */

import type { Metadata } from 'next';
import React from 'react';
import Link from 'next/link';

import { CrosshairCard } from '@/components';
import { LoginForm } from '@/features/auth';

export const metadata: Metadata = {
  title: 'Sign In',
  description: 'Sign in to access your saved CVs and history.',
};

export default function LoginPage() {
  return (
    <div style={{ width: '100%', maxWidth: '380px', margin: '0 auto' }}>
      <CrosshairCard title="SIGN IN">
        <LoginForm />

        <div
          style={{
            marginTop: 'var(--p-sp-16)',
            paddingTop: 'var(--p-sp-12)',
            borderTop: '1px dashed var(--border-secondary)',
            display: 'flex',
            flexDirection: 'column',
            gap: 'var(--p-sp-8)',
            textAlign: 'center',
            fontSize: 'var(--p-fs-xs)',
          }}
        >
          <div>
            <span style={{ color: 'var(--text-tertiary)' }}>Don't have an account? </span>
            <Link
              href="/register"
              style={{
                color: 'var(--signal-accent)',
                fontWeight: 600,
                textDecoration: 'none',
              }}
            >
              Create Account
            </Link>
          </div>

          <Link
            href="/cv-builder"
            className="btn btn--ghost"
            style={{ width: '100%', justifyContent: 'center', fontSize: 'var(--p-fs-xs)' }}
          >
            ← Back to CV Workbench
          </Link>
        </div>
      </CrosshairCard>
    </div>
  );
}
