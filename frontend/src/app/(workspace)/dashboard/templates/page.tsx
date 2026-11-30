import type { Metadata } from 'next';
import React from 'react';
import { TemplateGallery } from '@/features/cv-workbench';

export const metadata: Metadata = {
  title: 'Templates — Workspace',
  description:
    'Browse 32 curated resume templates and launch a new resume directly inside your EzCV workspace.',
};

export default function WorkspaceTemplatesPage() {
  return <TemplateGallery variant="workspace" />;
}
