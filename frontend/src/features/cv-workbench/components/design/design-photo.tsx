'use client';

import { useTranslations } from 'next-intl';

import { SegmentedButton } from '@/components/segmented-button';
import { Switch } from '@/components/switch';
import type { AvatarShape } from '@/contracts/cv.contract';

import { DesignCard, DesignField, type DesignGroupProps } from './design-group';
import styles from './design-panel.module.css';

/** Whether the uploaded photo is printed, and in which shape. */
export function DesignPhoto({ design, apply }: DesignGroupProps) {
  const t = useTranslations('workbench.design');
  const isShown = design.showAvatar !== false;

  return (
    <DesignCard title={t('avatarTitle')}>
      <Switch isSelected={isShown} onChange={(showAvatar) => apply({ showAvatar })}>
        {t('avatarShow')}
      </Switch>
      {isShown ? (
        <DesignField label={t('avatarShape')}>
          <SegmentedButton<AvatarShape>
            aria-label={t('avatarShape')}
            items={[
              { id: 'circle', label: t('avatarCircle') },
              { id: 'rounded', label: t('avatarRounded') },
              { id: 'square', label: t('avatarSquare') },
            ]}
            selectedKeys={[design.avatarShape ?? 'circle']}
            onSelectionChange={([avatarShape]) => apply({ avatarShape })}
          />
        </DesignField>
      ) : null}
      <p className={styles.note}>{t('avatarAtsNote')}</p>
    </DesignCard>
  );
}
