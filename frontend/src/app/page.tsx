/**
 * @file page.tsx
 * @description Home Page (Portfolio & Engineering Workbench Overview).
 *
 * 100% Server Component in the Thin Routing Layer.
 * Renders the tactile schematic PortfolioPage feature component.
 */

import type { Metadata } from 'next';
import React from 'react';

import { PortfolioPage } from '@/features/portfolio';

export const metadata: Metadata = {
  title: 'EzCV — Free ATS CV Builder & Resume Optimizer for Engineers',
  description:
    'Craft Harvard-standard ATS resumes, score your profile against real job descriptions, and fix missing skills with semantic matching. Free, open-source, and client-side private.',
};

export default function HomePage() {
  return <PortfolioPage />;
}
