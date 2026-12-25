'use client';

import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';
import { EditorBanner } from '@/components/editor-notice';

import { knownEditor } from './builder-frame';

interface ConflictBannerProps {
  /** Who made the other version, as far as the save knows. */
  clientName: string | null;
  onUseOther: () => void;
  onKeepMine: () => void;
}

/** Asks which version to go on with when this CV also changed elsewhere. Names nobody it does not know. */
export function ConflictBanner({ clientName, onUseOther, onKeepMine }: ConflictBannerProps) {
  const t = useTranslations('workbench.agent');
  const client = knownEditor(clientName);

  return (
    <EditorBanner
      text={
        <>
          {client ? t('conflictMessage', { client }) : t('conflictUnknown')} {t('conflictChoice')}
        </>
      }
    >
      <Button variant="tonal" onPress={onUseOther}>
        {t('useOther')}
      </Button>
      <Button variant="tonal" onPress={onKeepMine}>{t('keepMine')}</Button>
    </EditorBanner>
  );
}
