'use client';

import { useEffect } from 'react';
import dynamic from 'next/dynamic';

import { loadPdfJs } from '@/lib/load-pdfjs';
import { warmPdfEngine } from '@/lib/pdf-engine/forme-client';

import { usePublicCv } from '../hooks/use-public-cv';
import { PublicCvSheet } from './public-cv-sheet';
import { NetworkMessage, NotFoundMessage, UnreadableMessage } from './viewer-message';
import { PublicViewerSkeleton } from './viewer-skeleton';

// The only part of the page that needs React Aria, so it loads when a link turns out to be locked.
const PasswordGate = dynamic(() => import('./password-gate').then((m) => m.PasswordGate), {
  loading: () => <PublicViewerSkeleton />,
});

// Most links are to a CV.
const PublicLetterSheet = dynamic(() => import('./public-letter-sheet').then((m) => m.PublicLetterSheet), {
  loading: () => <PublicViewerSkeleton />,
});

interface PublicResumeViewProps {
  username: string;
  slug: string;
}

export function PublicResumeView({ username, slug }: PublicResumeViewProps) {
  const { state, isBusy, load } = usePublicCv(username, slug);

  // Several MB that every shared page needs: next to the document, not after it.
  useEffect(() => {
    warmPdfEngine();
    void loadPdfJs().catch(() => {});
  }, []);

  switch (state.status) {
    case 'loading':
      return <PublicViewerSkeleton />;
    case 'locked':
      return (
        <PasswordGate
          title={state.title}
          errorKey={state.error}
          attempt={state.attempt}
          isBusy={isBusy}
          onSubmit={(password) => void load(password)}
        />
      );
    case 'not-found':
      return <NotFoundMessage />;
    case 'unreadable':
      return <UnreadableMessage />;
    case 'network':
      return (
        <NetworkMessage
          messageKey={state.message}
          attempt={state.attempt}
          isBusy={isBusy}
          onRetry={() => void load()}
        />
      );
    case 'ready': {
      const Sheet = state.kind === 'letter' ? PublicLetterSheet : PublicCvSheet;
      return <Sheet doc={state.doc} username={username} focusTitle={state.focusTitle} />;
    }
  }
}
