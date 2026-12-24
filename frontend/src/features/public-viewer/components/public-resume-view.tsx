'use client';

import { usePublicCv } from '../hooks/use-public-cv';
import { PasswordGate } from './password-gate';
import { PublicCvSheet } from './public-cv-sheet';
import { PublicViewerSkeleton } from './viewer-skeleton';
import { NetworkMessage, NotFoundMessage } from './viewer-message';

interface PublicResumeViewProps {
  username: string;
  slug: string;
}

export function PublicResumeView({ username, slug }: PublicResumeViewProps) {
  const { state, isBusy, load } = usePublicCv(username, slug);

  switch (state.status) {
    case 'loading':
      return <PublicViewerSkeleton />;
    case 'locked':
      return (
        <PasswordGate
          title={state.title}
          errorKey={state.error}
          isBusy={isBusy}
          onSubmit={(password) => void load(password)}
        />
      );
    case 'not-found':
      return <NotFoundMessage />;
    case 'network':
      return <NetworkMessage isBusy={isBusy} onRetry={() => void load()} />;
    case 'ready':
      return <PublicCvSheet cv={state.cv} username={username} focusTitle={state.unlocked} />;
  }
}
