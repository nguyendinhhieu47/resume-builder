import type { Metadata } from 'next';
import React from 'react';
import { DashboardView } from '@/features/dashboard';

export const metadata: Metadata = {
  title: 'Workspace Dashboard — Resumes & Cover Letters',
  description: 'Manage your ATS resumes, cover letters, public share links, and 30-day version trash.',
};

export default function DashboardPage() {
  return <DashboardView />;
}
