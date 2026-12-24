'use client';

import { Lightbulb } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Select } from '@/components/select';
import { RichTooltip } from '@/components/tooltip';
import type { SkillDisplayStyle } from '@/contracts/cv.contract';

import type { UseCvBuilderReturn } from '../../hooks/use-cv-builder';
import styles from './skill-style-select.module.css';

const AUTO = 'auto';

/** How the CV draws skill levels. The Design tool has the same choice. */
export function SkillStyleSelect({ builder }: { builder: UseCvBuilderReturn }) {
  const t = useTranslations('workbench.design');
  const items: Array<{ id: SkillDisplayStyle | typeof AUTO; label: string }> = [
    { id: AUTO, label: t('accentAuto') },
    { id: 'inline', label: t('skillInline') },
    { id: 'pills', label: t('skillPills') },
    { id: 'bars', label: t('skillBars') },
    { id: 'dots', label: t('skillDots') },
    { id: 'stars', label: t('skillStars') },
  ];

  return (
    <div className={styles.row}>
      <Select
        className={styles.select}
        label={t('skillDisplay')}
        placeholder={t('accentAuto')}
        items={items}
        selectedKey={builder.cv.designConfig?.skillStyle ?? AUTO}
        onSelectionChange={(id) => builder.updateDesignConfig({ skillStyle: id === AUTO ? undefined : id })}
      />
      <RichTooltip
        icon={<Lightbulb />}
        triggerLabel={t('skillTooltipTitle')}
        title={t('skillTooltipTitle')}
        content={t('skillTooltipContent')}
      />
    </div>
  );
}
