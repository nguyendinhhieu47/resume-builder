'use client';

import { ArrowLeft, LogIn, RefreshCw } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { EditorNotice } from '@/components/editor-notice';
import { LinkButton } from '@/components/link-button';

import { signInHref } from './builder-frame';

interface BuilderMissingProps {
  documentId: string | undefined;
  /** Nobody is signed in, so it can be in an account. */
  canSignIn: boolean;
  isRetrying: boolean;
  onRetry: () => void;
}

/** Instead of the builder when no copy of the CV can be reached: other content could be saved as it. */
export function BuilderMissing({ documentId, canSignIn, isRetrying, onRetry }: BuilderMissingProps) {
  const t = useTranslations('workbench');
  return (
    <EditorNotice title={t('missing.title')} text={t(canSignIn ? 'missing.textSignedOut' : 'missing.text')}>
      {canSignIn ? (
        <LinkButton href={signInHref(documentId)} icon={<LogIn />}>
          {t('missing.signIn')}
        </LinkButton>
      ) : null}
      <Button variant={canSignIn ? 'tonal' : 'filled'} icon={<RefreshCw />} isLoading={isRetrying} onPress={onRetry}>
        {t('toolbar.retry')}
      </Button>
      <LinkButton variant="text" href="/dashboard" icon={<ArrowLeft />}>
        {t('toolbar.backTitle')}
      </LinkButton>
    </EditorNotice>
  );
}
