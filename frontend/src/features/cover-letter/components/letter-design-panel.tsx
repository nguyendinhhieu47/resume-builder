'use client';

import { useTranslations } from 'next-intl';

import { Card } from '@/components/card';
import { SegmentedButton } from '@/components/segmented-button';
import type { DesignConfig } from '@/contracts/cv.contract';

import styles from './letter-design-panel.module.css';

interface LetterDesignPanelProps {
  design: DesignConfig | undefined;
  onChange: (patch: Partial<DesignConfig>) => void;
}

/** Font and paper. */
export function LetterDesignPanel({ design, onChange }: LetterDesignPanelProps) {
  const t = useTranslations('workspace.coverLetter');

  return (
    <div className={styles.panel}>
      <Card className={styles.card}>
        <h2 className={styles.title}>{t('fontTitle')}</h2>
        <SegmentedButton
          aria-label={t('fontTitle')}
          items={[
            { id: 'serif', label: t('fontSerif') },
            { id: 'sans', label: t('fontSans') },
            { id: 'mono', label: t('fontMono') },
          ]}
          selectedKeys={[design?.fontFamily ?? 'serif']}
          onSelectionChange={([fontFamily]) => onChange({ fontFamily })}
        />
      </Card>
      <Card className={styles.card}>
        <h2 className={styles.title}>{t('paperTitle')}</h2>
        <SegmentedButton
          aria-label={t('paperTitle')}
          items={[
            { id: 'a4', label: t('paperA4') },
            { id: 'letter', label: t('paperLetter') },
          ]}
          selectedKeys={[design?.paperSize ?? 'a4']}
          onSelectionChange={([paperSize]) => onChange({ paperSize })}
        />
      </Card>
    </div>
  );
}
