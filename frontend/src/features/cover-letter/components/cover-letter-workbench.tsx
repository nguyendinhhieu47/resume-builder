'use client';

import { useTranslations } from 'next-intl';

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
    const { draft, signInHref } = view;
    return (
      <LetterMissing
        onRetry={editor.reload}
        onOpenDraft={draft ? () => editor.openDraft(draft) : undefined}
        signInHref={signInHref}
        backHref={BACK_HREF}
      />
    );
  }
  return <LetterEditor key={view.key} letter={view.letter} editor={editor} backHref={BACK_HREF} />;
}
