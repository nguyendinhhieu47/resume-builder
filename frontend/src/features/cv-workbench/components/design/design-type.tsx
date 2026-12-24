'use client';

import { useTranslations } from 'next-intl';

import { Radio, RadioGroup } from '@/components/radio-group';
import { Select } from '@/components/select';
import { Slider } from '@/components/slider';

import { ACCENT_COLORS, FALLBACK_ACCENT } from './design-colors';
import { AUTO, DesignCard, type DesignGroupProps } from './design-group';
import styles from './design-panel.module.css';

type FontChoice = 'auto' | 'serif' | 'sans' | 'mono';

const CUSTOM = 'custom';

/** Font, text size and accent colour. */
export function DesignType({ design, spec, apply }: DesignGroupProps) {
  const t = useTranslations('workbench.design');
  const color = design.primaryColor;
  const isCustom = Boolean(color) && !ACCENT_COLORS.some(({ hex }) => hex === color);
  const templateAccent = /^#[0-9a-f]{6}$/i.test(spec.colors.accent) ? spec.colors.accent : FALLBACK_ACCENT;

  return (
    <DesignCard title={t('groups.type')}>
      <Select<FontChoice>
        variant="outlined"
        label={t('fontFamily')}
        placeholder={t('fontFamily')}
        items={[
          { id: 'auto', label: t('autoTemplate') },
          { id: 'serif', label: t('fontSerif') },
          { id: 'sans', label: t('fontSans') },
          { id: 'mono', label: t('fontMono') },
        ]}
        selectedKey={design.fontFamily ?? AUTO}
        onSelectionChange={(font) => apply({ fontFamily: font === 'auto' ? undefined : font })}
      />
      <Slider
        label={`${t('fontSize')} (pt)`}
        minValue={8.5}
        maxValue={13}
        step={0.5}
        value={design.fontSize ?? spec.defaultBaseFontSize}
        onChange={(fontSize) => apply({ fontSize }, 'fontSize')}
      />
      <RadioGroup
        label={t('accentColor')}
        orientation="horizontal"
        value={isCustom ? CUSTOM : (color ?? AUTO)}
        onChange={(next) => {
          if (next !== CUSTOM) apply({ primaryColor: next === AUTO ? undefined : next });
        }}
      >
        <Radio value={AUTO}>{t('accentAuto')}</Radio>
        {ACCENT_COLORS.map(({ hex, name }) => (
          <Radio key={hex} value={hex}>
            <span className={styles.swatch} style={{ backgroundColor: hex }} aria-hidden="true" />
            {t(`colors.${name}`)}
          </Radio>
        ))}
        {isCustom ? (
          <Radio value={CUSTOM}>
            <span className={styles.swatch} style={{ backgroundColor: color }} aria-hidden="true" />
            {t('colors.custom', { hex: color! })}
          </Radio>
        ) : null}
      </RadioGroup>
      <label className={styles.colorPicker}>
        <input
          type="color"
          className={styles.colorInput}
          value={color ?? templateAccent}
          onChange={(event) => apply({ primaryColor: event.target.value }, 'primaryColor')}
        />
        {t('customHexTitle')}
      </label>
    </DesignCard>
  );
}
