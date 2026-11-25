/**
 * @file page.tsx
 * @description CV Template Selection Route segment in (editorial) Route Group.
 *
 * 100% Server Component in the Thin Routing Layer.
 * Renders the interactive TemplateGallery feature component alongside the global Header and Footer.
 */

import type { Metadata } from 'next';
import React from 'react';
import { TemplateGallery } from '@/features/cv-workbench';

export const metadata: Metadata = {
  title: 'CV Templates Catalog — ATS-Optimized Formats',
  description:
    'Browse Fortune 500 ATS-vetted resume templates. Single-column Harvard standard, modern Silicon Valley engineering, and developer monospace designs.',
};

export default function TemplatesPage() {
  return <TemplateGallery />;
}
