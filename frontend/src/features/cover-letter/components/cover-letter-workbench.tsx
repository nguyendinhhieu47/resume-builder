'use client';

import { useTranslations } from 'next-intl';

import { TrashedNotice } from '@/components/trashed-document';

import { useCoverLetter } from '../hooks/use-cover-letter';
import { LetterEditor } from './letter-editor';
import { LetterLoading } from './letter-loading';
import { LetterMissing } from './letter-missing';

const BACK_HREF = '/dashboard';

/** The cover letter of the URL's `?id=`, or a new one that becomes a document on its first edit. */
export function CoverLetterWorkbench() {
  const t = useTranslations('workspace.coverLetter');
  const editor = useCoverLetter();
  const { view } = editor;

  if (view.phase === 'loading') return <LetterLoading label={t('loading')} />;
  if (view.phase === 'missing') {
    return (
      <LetterMissing
        onRetry={editor.reload}
        onOpenDraft={view.draft ? () => editor.openDraft(view) : undefined}
        signInHref={view.signInHref}
        backHref={BACK_HREF}
      />
    );
  }
  if (view.phase === 'trashed') {
    return (
      <TrashedNotice
        kind="letter"
        documentId={view.documentId}
        getOwner={() => view.owner}
        onRestored={editor.reload}
        isOpening={false}
        back={{ href: BACK_HREF, label: t('backDashboard') }}
      />
    );
  }
  return (
    <LetterEditor
      key={view.key}
      letter={view.letter}
      unsent={view.unsent}
      isTrashed={view.isTrashed}
      editor={editor}
      backHref={BACK_HREF}
    />
  );
}
