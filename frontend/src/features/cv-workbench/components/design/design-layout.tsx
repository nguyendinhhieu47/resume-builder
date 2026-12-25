'use client';

import { useTranslations } from 'next-intl';

import { SegmentedButton } from '@/components/segmented-button';
import { Select } from '@/components/select';
import { Slider } from '@/components/slider';
import type { SkillDisplayStyle } from '@/contracts/cv.contract';

import { AUTO, DesignCard, DesignField, type DesignGroupProps } from './design-group';

type SkillChoice = 'auto' | SkillDisplayStyle;

/** Margins, how skills are drawn and the side of the second column. */
export function DesignLayout({ design, spec, apply }: DesignGroupProps) {
  const t = useTranslations('workbench.design');

  return (
    <DesignCard title={t('groups.layout')}>
      <Slider
        label={t('margins')}
        minValue={10}
        maxValue={26}
        step={1}
        formatOptions={{ style: 'unit', unit: 'millimeter' }}
        value={design.marginMm ?? spec.defaultMarginMm}
        onChange={(marginMm) => apply({ marginMm }, 'marginMm')}
      />
      <Select<SkillChoice>
        variant="outlined"
        label={t('skillDisplay')}
        placeholder={t('skillDisplay')}
        items={[
          { id: 'auto', label: t('autoTemplate') },
          { id: 'inline', label: t('skillInline') },
          { id: 'pills', label: t('skillPills') },
          { id: 'bars', label: t('skillBars') },
          { id: 'dots', label: t('skillDots') },
          { id: 'stars', label: t('skillStars') },
        ]}
        selectedKey={design.skillStyle ?? AUTO}
        onSelectionChange={(style) => apply({ skillStyle: style === 'auto' ? undefined : style })}
        supportingText={t('skillTooltipContent')}
      />
      <DesignField label={t('sidebarSide')}>
        <SegmentedButton<'auto' | 'left' | 'right'>
          aria-label={t('sidebarSide')}
          items={[
            { id: 'auto', label: t('accentAuto') },
            { id: 'left', label: t('sidebarLeft') },
            { id: 'right', label: t('sidebarRight') },
          ]}
          selectedKeys={[design.sidebarPosition ?? AUTO]}
          onSelectionChange={([side]) => apply({ sidebarPosition: side === 'auto' ? undefined : side })}
        />
      </DesignField>
    </DesignCard>
  );
}
