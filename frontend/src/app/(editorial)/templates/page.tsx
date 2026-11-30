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
  title: 'Resume Templates',
  description:
    'Browse clean single-column and two-column resume templates ready for clear reading and instant PDF export.',
};

export default function TemplatesPage() {
  return <TemplateGallery variant="public" />;
}
