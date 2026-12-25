'use client';

import { TriangleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/button';

import { knownEditor } from './builder-frame';
import styles from './conflict-banner.module.css';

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
    <div className={styles.banner} data-status="warning" role="alert">
      <TriangleAlert className={styles.icon} aria-hidden="true" />
      <p className={styles.text}>
        {client ? t('conflictMessage', { client }) : t('conflictUnknown')} {t('conflictChoice')}
      </p>
      <div className={styles.actions}>
        <Button variant="tonal" onPress={onUseOther}>
          {t('useOther')}
        </Button>
        <Button variant="tonal" onPress={onKeepMine}>{t('keepMine')}</Button>
      </div>
    </div>
  );
}
