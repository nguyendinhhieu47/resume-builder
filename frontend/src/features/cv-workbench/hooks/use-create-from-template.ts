'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';

import { createResumeFromChoice, type NewResumeChoice } from '@/lib/workspace/create-resume';
import { fetchWorkspaceDocumentSummaries } from '@/lib/workspace/documents-repo';

import { createFailure, type CreateFailure } from '../lib/create-failure';

/**
 * Creates one résumé and opens it in the builder. Until that is over, asking again does nothing.
 * A failure is told only while its template is still the open one.
 */
export function useCreateFromTemplate(openTemplateId: string | null) {
  const t = useTranslations('editorial.templates');
  const uiLocale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [isCreating, setCreating] = useState(false);
  const [failure, setFailure] = useState<{ templateId?: string; reason: CreateFailure } | null>(null);
  const [failureView, setFailureView] = useState(openTemplateId);
  if (failureView !== openTemplateId) {
    setFailureView(openTemplateId);
    setFailure(null);
  }
  // State arrives a render late: too late for the second press of a double click.
  const isBusy = useRef(false);
  const isHere = useRef(false);

  useEffect(() => {
    isHere.current = true;
    return () => {
      isHere.current = false;
    };
  }, []);

  const create = async (choice: NewResumeChoice): Promise<void> => {
    if (isBusy.current) return;
    isBusy.current = true;
    setCreating(true);
    setFailure(null);
    // Somebody who has left the page meanwhile is not pulled away from the next one.
    const open = (href: string) => {
      if (isHere.current) router.push(href);
    };
    try {
      const documents = await fetchWorkspaceDocumentSummaries();
      const created = await createResumeFromChoice(choice, {
        uiLocale,
        blankTitle: t('blankTitle'),
        resumeCount: documents.filter(({ docType }) => docType === 'resume').length,
      });
      // Still busy: the builder is on its way.
      open(`/cv-builder?id=${encodeURIComponent(created.id)}`);
    } catch (error) {
      isBusy.current = false;
      setCreating(false);
      const reason = createFailure(error);
      if (reason === 'signed-out') open(`/login?redirectTo=${encodeURIComponent(pathname)}`);
      else setFailure({ templateId: choice.templateId, reason });
    }
  };

  return {
    create,
    isCreating,
    // One that arrives late belongs to a template that is no longer open.
    failure: failure?.templateId === openTemplateId ? failure?.reason : undefined,
  };
}
