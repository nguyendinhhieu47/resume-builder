'use client';

import { useRef, useState } from 'react';
import { ArrowLeft, ArchiveRestore } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { EditorBanner, EditorNotice } from '@/components/editor-notice';
import type { EditorBack } from '@/components/editor-shell';
import { LinkButton } from '@/components/link-button';
import { snackbars } from '@/components/snackbar';
import { isGuestFull } from '@/lib/api-failure';
import { restoreWorkspaceDocument } from '@/lib/workspace/document-actions';
import type { WorkOwner } from '@/lib/workspace/work-owner';

export interface TrashedBannerProps {
  kind: 'cv' | 'letter';
  documentId: string;
  /** Whose document it is: it is restored for them only. */
  getOwner: () => WorkOwner | undefined;
  onRestored: () => void;
}

export interface TrashedNoticeProps extends TrashedBannerProps {
  back: EditorBack;
  /** The restored document is on its way. */
  isOpening: boolean;
}

function useRestore({ documentId, getOwner, onRestored }: TrashedBannerProps) {
  const t = useTranslations('common.trashed');
  const tCommon = useTranslations('common.workspace');
  const [isRestoring, setRestoring] = useState(false);
  /** The message about the last try, which must not stay next to a restored document. */
  const failure = useRef<string>(undefined);

  const restore = async () => {
    setRestoring(true);
    if (failure.current) snackbars.close(failure.current);
    try {
      await restoreWorkspaceDocument(documentId, getOwner());
      onRestored();
    } catch (error) {
      failure.current = snackbars.add({ text: t(isGuestFull(error) ? 'guestFull' : 'restoreFailed'), closeLabel: tCommon('close') });
    } finally {
      setRestoring(false);
    }
  };
  return { t, isRestoring, restore };
}

/** Instead of an editor: what is in the trash is restored before it is edited. */
export function TrashedNotice(props: TrashedNoticeProps) {
  const { t, isRestoring, restore } = useRestore(props);
  const { kind, back, isOpening } = props;
  return (
    <EditorNotice title={t(kind === 'cv' ? 'titleCv' : 'titleLetter')} text={t('text')}>
      <Button icon={<ArchiveRestore />} isLoading={isRestoring || isOpening} onPress={() => void restore()}>
        {t('restore')}
      </Button>
      <LinkButton variant="text" href={back.href} icon={<ArrowLeft />}>
        {back.label}
      </LinkButton>
    </EditorNotice>
  );
}

/** Above an open editor whose document went to the trash meanwhile. */
export function TrashedBanner(props: TrashedBannerProps) {
  const { t, isRestoring, restore } = useRestore(props);
  return (
    <EditorBanner text={t(props.kind === 'cv' ? 'bannerCv' : 'bannerLetter')}>
      <Button variant="tonal" icon={<ArchiveRestore />} isLoading={isRestoring} onPress={() => void restore()}>
        {t('restore')}
      </Button>
    </EditorBanner>
  );
}
