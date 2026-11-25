/**
 * @file page.tsx
 * @description Register page route segment in (auth) Route Group.
 *
 * 100% Server Component in the Thin Routing Layer.
 * Assembles the `RegisterForm` leaf component from `@/features/auth`
 * inside a shared `CrosshairCard`.
 */

import type { Metadata } from 'next';
import React from 'react';
import Link from 'next/link';

import { CrosshairCard } from '@/components';
import { RegisterForm } from '@/features/auth';

export const metadata: Metadata = {
  title: 'Create Account',
  description: 'Create an account to save your CV profiles, track revisions, and sync across devices.',
};

export default function RegisterPage() {
  return (
    <div style={{ width: '100%', maxWidth: '380px', margin: '0 auto' }}>
      <CrosshairCard title="CREATE ACCOUNT">
        <RegisterForm />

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
            <span style={{ color: 'var(--text-tertiary)' }}>Already have an account? </span>
            <Link
              href="/login"
              style={{
                color: 'var(--signal-accent)',
                fontWeight: 600,
                textDecoration: 'none',
              }}
            >
              Sign In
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
